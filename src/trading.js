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
  if (!['BUY', 'SELL'].includes(side)) throw new TradingError('side must be BUY or SELL.');
  if (!Number.isInteger(quantity) || quantity <= 0) throw new TradingError('quantity must be a positive whole number.');
  return { stock, symbol, side, quantity };
}

export function placeOrder(input) {
  const { stock, symbol, side, quantity } = validateOrder(input);
  const state = loadState();
  const price = stock.price;
  const value = round(price * quantity);
  const holding = state.holdings[symbol] || { symbol, name: stock.name, sector: stock.sector, quantity: 0, averagePrice: 0 };

  if (side === 'BUY') {
    if (state.cash < value) throw new TradingError('Insufficient virtual cash.');
    const newQuantity = holding.quantity + quantity;
    holding.averagePrice = round(((holding.quantity * holding.averagePrice) + value) / newQuantity);
    holding.quantity = newQuantity;
    state.cash = round(state.cash - value);
    state.holdings[symbol] = holding;
  } else {
    if (holding.quantity < quantity) throw new TradingError('Insufficient shares to sell.');
    state.cash = round(state.cash + value);
    state.realizedProfitLoss = round(state.realizedProfitLoss + ((price - holding.averagePrice) * quantity));
    holding.quantity -= quantity;
    if (holding.quantity === 0) delete state.holdings[symbol];
    else state.holdings[symbol] = holding;
  }

  const timestamp = new Date().toISOString();
  const order = { id: crypto.randomUUID(), symbol, name: stock.name, side, quantity, price, value, status: 'EXECUTED', timestamp };
  state.orders.unshift(order);
  state.transactions.unshift({ ...order, realizedProfitLoss: side === 'SELL' ? round((price - holding.averagePrice) * quantity) : 0 });
  saveState(state);
  return order;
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
  return {
    cash: state.cash,
    investment,
    totalValue: round(state.cash + investment),
    realizedProfitLoss: state.realizedProfitLoss,
    unrealizedProfitLoss: round(totalProfitLoss - state.realizedProfitLoss),
    totalProfitLoss,
    holdings
  };
}

export function getOrders() { return loadState().orders; }
export function getTransactions() { return loadState().transactions; }
export function getCashMovements() { return loadState().cashMovements; }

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
