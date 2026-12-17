import { findStock } from './market.js';
import { loadState, saveState } from './store.js';

const round = (value) => Math.round(value * 100) / 100;

export class TradingError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function validateOrder(input) {
  const symbol = String(input.symbol || '').toUpperCase();
  const side = String(input.side || '').toUpperCase();
  const quantity = Number(input.quantity);
  const stock = findStock(symbol);
  if (!stock) throw new TradingError('Unknown stock symbol.');
  if (stock.circuitStatus) throw new TradingError(`${symbol} is under ${stock.circuitStatus === 'UPPER_CIRCUIT' ? 'upper' : 'lower'} circuit. Trading is halted for the day.`);
  if (!['BUY', 'SELL'].includes(side)) throw new TradingError('side must be BUY or SELL.');
  if (!Number.isInteger(quantity) || quantity <= 0) throw new TradingError('quantity must be a positive whole number.');
  return { stock, symbol, side, quantity };
}

function executeOrder(state, order, stock, timestamp = new Date().toISOString()) {
  const price = stock.price;
  const value = round(price * order.quantity);
  const holding = state.holdings[order.symbol] || { symbol: order.symbol, name: stock.name, sector: stock.sector, quantity: 0, averagePrice: 0, acquiredAt: timestamp };
  let realizedProfitLoss = 0;
  let shortTermCapitalGainsTax = 0;
  if (order.side === 'BUY') {
    if (state.cash < value) throw new TradingError('Insufficient virtual cash.');
    const newQuantity = holding.quantity + order.quantity;
    holding.averagePrice = round(((holding.quantity * holding.averagePrice) + value) / newQuantity);
    holding.quantity = newQuantity;
    holding.acquiredAt ??= timestamp;
    state.cash = round(state.cash - value);
    state.holdings[order.symbol] = holding;
  } else {
    if (holding.quantity < order.quantity) throw new TradingError('Insufficient shares to sell.');
    realizedProfitLoss = round((price - holding.averagePrice) * order.quantity);
    const heldForMs = new Date(timestamp).getTime() - new Date(holding.acquiredAt || timestamp).getTime();
    shortTermCapitalGainsTax = heldForMs < 365 * 24 * 60 * 60 * 1000 ? round(Math.max(0, realizedProfitLoss) * 0.15) : 0;
    state.cash = round(state.cash + value - shortTermCapitalGainsTax);
    state.realizedProfitLoss = round(state.realizedProfitLoss + realizedProfitLoss);
    holding.quantity -= order.quantity;
    if (holding.quantity === 0) delete state.holdings[order.symbol];
    else state.holdings[order.symbol] = holding;
  }
  Object.assign(order, { name: stock.name, type: order.type || 'MARKET', price, value, status: 'EXECUTED', executedAt: timestamp, timestamp, realizedProfitLoss, shortTermCapitalGainsTax, netSettlement: round(order.side === 'SELL' ? value - shortTermCapitalGainsTax : value) });
  state.transactions.unshift({ ...order });
  return order;
}

export function placeOrder(input) {
  const { stock, symbol, side, quantity } = validateOrder(input);
  const state = loadState();
  const order = { id: crypto.randomUUID(), symbol, side, quantity, type: 'MARKET', status: 'PENDING', createdAt: new Date().toISOString() };
  executeOrder(state, order, stock);
  state.orders.unshift(order);
  saveState(state);
  return order;
}

export function placeLimitOrder(input) {
  const { stock, symbol, side, quantity } = validateOrder(input);
  const limitPrice = Number(input.limitPrice);
  const scheduledFor = new Date(input.executeAt);
  if (!Number.isFinite(limitPrice) || limitPrice <= 0) throw new TradingError('limitPrice must be greater than zero.');
  if (Number.isNaN(scheduledFor.getTime()) || scheduledFor.getTime() <= Date.now()) throw new TradingError('Choose a future execution time.');
  const state = loadState();
  const order = { id: crypto.randomUUID(), symbol, name: stock.name, side, quantity, type: 'LIMIT', limitPrice: round(limitPrice), scheduledFor: scheduledFor.toISOString(), status: 'SCHEDULED', createdAt: new Date().toISOString() };
  state.orders.unshift(order);
  saveState(state);
  return order;
}

export function processScheduledOrders(now = new Date()) {
  const state = loadState();
  const dueOrders = state.orders.filter((order) => order.status === 'SCHEDULED' && new Date(order.scheduledFor) <= now);
  for (const order of dueOrders) {
    const stock = findStock(order.symbol);
    const priceMatches = order.side === 'BUY' ? stock.price <= order.limitPrice : stock.price >= order.limitPrice;
    if (!priceMatches) {
      Object.assign(order, { status: 'EXPIRED', processedAt: now.toISOString(), reason: 'Limit price was not met at the scheduled execution time.' });
      continue;
    }
    try { executeOrder(state, order, stock, now.toISOString()); }
    catch (error) { Object.assign(order, { status: 'REJECTED', processedAt: now.toISOString(), reason: error.message }); }
  }
  if (dueOrders.length) saveState(state);
  return dueOrders;
}

export function getPortfolio() {
  const state = loadState();
  const holdings = Object.values(state.holdings).map((holding) => {
    const stock = findStock(holding.symbol);
    const currentPrice = stock.price;
    const currentValue = round(currentPrice * holding.quantity);
    const unrealizedProfitLoss = round((currentPrice - holding.averagePrice) * holding.quantity);
    return { ...holding, currentPrice, currentValue, unrealizedProfitLoss };
  });
  const investment = round(holdings.reduce((sum, holding) => sum + holding.currentValue, 0));
  const totalProfitLoss = round(holdings.reduce((sum, holding) => sum + holding.unrealizedProfitLoss, state.realizedProfitLoss));
  return { cash: state.cash, investment, totalValue: round(state.cash + investment), realizedProfitLoss: state.realizedProfitLoss, unrealizedProfitLoss: round(totalProfitLoss - state.realizedProfitLoss), totalProfitLoss, holdings };
}

export function getOrders() { return loadState().orders; }
export function getTransactions() { return loadState().transactions; }
export function getCashMovements() { return loadState().cashMovements; }

export function createTransactionStatement() {
  const header = ['Transaction ID', 'Executed at', 'Side', 'Order type', 'Symbol', 'Company', 'Quantity', 'Price (INR)', 'Value (INR)', 'Realised P/L (INR)', 'STCG Tax at 15% (INR)', 'Net Settlement (INR)'];
  const escape = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`;
  const rows = getTransactions().map((transaction) => [transaction.id, transaction.executedAt || transaction.timestamp, transaction.side, transaction.type || 'MARKET', transaction.symbol, transaction.name, transaction.quantity, transaction.price, transaction.value, transaction.realizedProfitLoss, transaction.shortTermCapitalGainsTax, transaction.netSettlement].map(escape).join(','));
  return [header.map(escape).join(','), ...rows].join('\n');
}

export function moveCash(input) {
  const action = String(input.action || '').toUpperCase();
  const amount = Number(input.amount);
  if (!['DEPOSIT', 'WITHDRAW'].includes(action)) throw new TradingError('action must be DEPOSIT or WITHDRAW.');
  if (!Number.isFinite(amount) || amount <= 0) throw new TradingError('amount must be greater than zero.');
  const state = loadState();
  const roundedAmount = round(amount);
  if (action === 'WITHDRAW' && state.cash < roundedAmount) throw new TradingError('Insufficient virtual cash to withdraw.');
  state.cash = round(action === 'DEPOSIT' ? state.cash + roundedAmount : state.cash - roundedAmount);
  const movement = { id: crypto.randomUUID(), action, amount: roundedAmount, cashAfter: state.cash, timestamp: new Date().toISOString() };
  state.cashMovements.unshift(movement);
  saveState(state);
  return movement;
}
