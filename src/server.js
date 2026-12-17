import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getCandles, getMarket, tickMarket } from './market.js';
import { TradingError, createTransactionStatement, getCashMovements, getOrders, getPortfolio, getTransactions, moveCash, placeLimitOrder, placeOrder, processScheduledOrders } from './trading.js';
import { resetState } from './store.js';

const app = express();
const port = process.env.PORT || 3000;
app.use(express.json());
app.use(express.static(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public')));

app.get('/api/market', (_req, res) => res.json({ stocks: getMarket(), updatedAt: new Date().toISOString() }));
app.get('/api/health', (_req, res) => res.json({ status: 'ok', timestamp: new Date().toISOString() }));
app.get('/api/market/:symbol/candles', (req, res) => {
  const candles = getCandles(req.params.symbol);
  if (!candles) return res.status(404).json({ error: 'Unknown stock symbol.' });
  return res.json({ candles });
});
app.get('/api/portfolio', (_req, res) => res.json(getPortfolio()));
// A serverless instance may sleep between timer ticks. Processing here means
// an open dashboard still executes due scheduled orders reliably on refresh.
app.get('/api/orders', (_req, res) => {
  processScheduledOrders();
  res.json({ orders: getOrders() });
});
app.get('/api/transactions', (_req, res) => res.json({ transactions: getTransactions() }));
app.get('/api/statements/transactions.csv', (_req, res) => {
  const date = new Date().toISOString().slice(0, 10);
  res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="market-watch-transactions-${date}.csv"` });
  res.send(createTransactionStatement());
});
app.get('/api/cash-movements', (_req, res) => res.json({ movements: getCashMovements() }));
app.post('/api/orders', (req, res, next) => { try { res.status(201).json({ order: placeOrder(req.body), portfolio: getPortfolio() }); } catch (error) { next(error); } });
app.post('/api/limit-orders', (req, res, next) => { try { res.status(201).json({ order: placeLimitOrder(req.body) }); } catch (error) { next(error); } });
app.post('/api/cash-movements', (req, res, next) => { try { res.status(201).json({ movement: moveCash(req.body), portfolio: getPortfolio() }); } catch (error) { next(error); } });
app.post('/api/reset', (_req, res) => { resetState(); res.json({ portfolio: getPortfolio() }); });
app.use((error, _req, res, _next) => {
  if (error instanceof TradingError) return res.status(error.status).json({ error: error.message });
  console.error(error);
  return res.status(500).json({ error: 'Unexpected server error.' });
});

setInterval(() => { tickMarket(); processScheduledOrders(); }, 3000).unref();
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  app.listen(port, () => console.log(`Market Watch running at http://localhost:${port}`));
}

export default app;
