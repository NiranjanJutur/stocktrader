const STOCKS = [
  ['RELIANCE', 'Reliance Industries', 'Energy', 2945],
  ['TCS', 'Tata Consultancy Services', 'IT', 4120],
  ['INFY', 'Infosys', 'IT', 1875],
  ['HDFCBANK', 'HDFC Bank', 'Financials', 1760],
  ['ICICIBANK', 'ICICI Bank', 'Financials', 1310],
  ['BHARTIARTL', 'Bharti Airtel', 'Telecom', 1680],
  ['ITC', 'ITC', 'Consumer', 462],
  ['LT', 'Larsen & Toubro', 'Industrials', 3615],
  ['MARUTI', 'Maruti Suzuki', 'Automotive', 12100],
  ['SUNPHARMA', 'Sun Pharma', 'Healthcare', 1780]
].map(([symbol, name, sector, price]) => ({ symbol, name, sector, price, previousClose: price, dayOpen: price, circuitStatus: null }));

const market = new Map(STOCKS.map((stock) => [stock.symbol, stock]));
const candles = new Map(STOCKS.map((stock) => [stock.symbol, Array.from({ length: 30 }, (_, index) => {
  const open = round(stock.price * (1 + (Math.random() - 0.5) * 0.02));
  const close = round(open * (1 + (Math.random() - 0.5) * 0.015));
  return { open, close, high: round(Math.max(open, close) * 1.004), low: round(Math.min(open, close) * 0.996), timestamp: Date.now() - (30 - index) * 3000 };
})]));

function round(value) {
  return Math.round(value * 100) / 100;
}

export function getMarket() {
  return [...market.values()].map((stock) => ({
    ...stock,
    change: round(stock.price - stock.previousClose),
    changePercent: round(((stock.price - stock.previousClose) / stock.previousClose) * 100),
    dayChangePercent: round(((stock.price - stock.dayOpen) / stock.dayOpen) * 100),
    upperCircuit: round(stock.dayOpen * 1.1),
    lowerCircuit: round(stock.dayOpen * 0.9)
  }));
}

export function findStock(symbol) {
  return market.get(String(symbol || '').toUpperCase());
}

export function getCandles(symbol) {
  return candles.get(String(symbol || '').toUpperCase()) || null;
}

export function tickMarket() {
  for (const stock of market.values()) {
    if (stock.circuitStatus) continue;
    const open = stock.price;
    const movement = (Math.random() - 0.48) * 0.012;
    const nextPrice = round(Math.max(1, stock.price * (1 + movement)));
    const upperCircuit = round(stock.dayOpen * 1.1);
    const lowerCircuit = round(stock.dayOpen * 0.9);
    if (nextPrice >= upperCircuit) { stock.price = upperCircuit; stock.circuitStatus = 'UPPER_CIRCUIT'; }
    else if (nextPrice <= lowerCircuit) { stock.price = lowerCircuit; stock.circuitStatus = 'LOWER_CIRCUIT'; }
    else stock.price = nextPrice;
    const series = candles.get(stock.symbol);
    series.push({ open, close: stock.price, high: round(Math.max(open, stock.price) * (1 + Math.random() * 0.003)), low: round(Math.min(open, stock.price) * (1 - Math.random() * 0.003)), timestamp: Date.now() });
    if (series.length > 50) series.shift();
  }
  return getMarket();
}
