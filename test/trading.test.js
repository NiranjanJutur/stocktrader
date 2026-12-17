import test from 'node:test';
import assert from 'node:assert/strict';
import { resetState } from '../src/store.js';
import { findStock, getCandles, tickMarket } from '../src/market.js';
import { createTransactionStatement, getOrders, getPortfolio, getTransactions, moveCash, placeLimitOrder, placeOrder, processScheduledOrders } from '../src/trading.js';

test('buying updates cash, quantity and average price', () => {
  resetState();
  const stock = findStock('TCS');
  placeOrder({ symbol: 'TCS', side: 'BUY', quantity: 2 });
  const portfolio = getPortfolio();
  assert.equal(portfolio.holdings[0].quantity, 2);
  assert.equal(portfolio.holdings[0].averagePrice, stock.price);
  assert.equal(portfolio.cash, 100000 - stock.price * 2);
});

test('selling unavailable shares is rejected', () => {
  resetState();
  assert.throws(() => placeOrder({ symbol: 'TCS', side: 'SELL', quantity: 1 }), /Insufficient shares/);
});

test('virtual cash can be deposited and withdrawn with validation', () => {
  resetState();
  moveCash({ action: 'DEPOSIT', amount: 5000 });
  moveCash({ action: 'WITHDRAW', amount: 1250 });
  assert.equal(getPortfolio().cash, 103750);
  assert.throws(() => moveCash({ action: 'WITHDRAW', amount: 200000 }), /Insufficient virtual cash/);
});

test('scheduled limit order executes only after its scheduled time when the limit is met', () => {
  resetState();
  const executeAt = new Date(Date.now() + 2000);
  const order = placeLimitOrder({ symbol: 'ITC', side: 'BUY', quantity: 2, limitPrice: 100000, executeAt: executeAt.toISOString() });
  assert.equal(order.status, 'SCHEDULED');
  processScheduledOrders(new Date(Date.now() + 1000));
  assert.equal(getOrders()[0].status, 'SCHEDULED');
  processScheduledOrders(new Date(Date.now() + 3000));
  assert.equal(getOrders()[0].status, 'EXECUTED');
  assert.equal(getPortfolio().holdings[0].quantity, 2);
});

test('transaction statement exports CSV columns and executed transactions', () => {
  resetState();
  placeOrder({ symbol: 'ITC', side: 'BUY', quantity: 1 });
  const statement = createTransactionStatement();
  assert.match(statement, /Transaction ID/);
  assert.match(statement, /"ITC"/);
  assert.match(statement, /"MARKET"/);
});

test('a profitable sale held under one year applies 15 percent STCG tax', () => {
  resetState();
  const stock = findStock('ITC');
  placeOrder({ symbol: 'ITC', side: 'BUY', quantity: 1 });
  stock.price += 100;
  placeOrder({ symbol: 'ITC', side: 'SELL', quantity: 1 });
  const transaction = getTransactions()[0];
  assert.equal(transaction.realizedProfitLoss, 100);
  assert.equal(transaction.shortTermCapitalGainsTax, 15);
  assert.equal(transaction.netSettlement, stock.price - 15);
});

test('live chart candles retain their open and aggregate high, low and close', () => {
  const before = getCandles('RELIANCE').at(-1);
  tickMarket();
  const after = getCandles('RELIANCE').at(-1);
  assert.equal(after.timestamp, before.timestamp);
  assert.equal(after.open, before.open);
  assert.ok(after.high >= Math.max(after.open, after.close));
  assert.ok(after.low <= Math.min(after.open, after.close));
});
