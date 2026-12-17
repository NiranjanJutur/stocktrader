import test from 'node:test';
import assert from 'node:assert/strict';
import { resetState } from '../src/store.js';
import { findStock } from '../src/market.js';
import { getPortfolio, moveCash, placeOrder } from '../src/trading.js';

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
