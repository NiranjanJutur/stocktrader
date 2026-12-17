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
].map(([symbol, name, sector, price]) => ({
  symbol, name, sector, price, previousClose: price, dayOpen: price,
  circuitStatus: null, momentum: 0
}));

const market = new Map(STOCKS.map((stock) => [stock.symbol, stock]));
const CANDLE_INTERVAL_MS = 15_000;
const candles = new Map(STOCKS.map((stock) => {
  let price = stock.price * 0.996;
  const history = Array.from({ length: 30 }, (_, index) => {
    const open = round(price);
    price *= 1 + (Math.random() - 0.5) * 0.0016;
    const close = round(price);
    return {
      open, close,
      high: round(Math.max(open, close) * 1.0004),
      low: round(Math.min(open, close) * 0.9996),
      timestamp: Math.floor((Date.now() - (29 - index) * CANDLE_INTERVAL_MS) / CANDLE_INTERVAL_MS) * CANDLE_INTERVAL_MS
    };
  });
  // Keep the final historical candle connected to the opening live quote.
  history.at(-1).close = stock.price;
  history.at(-1).high = Math.max(history.at(-1).high, stock.price);
  history.at(-1).low = Math.min(history.at(-1).low, stock.price);
  return [stock.symbol, history];
}));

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
    // Keep a small, decaying direction between ticks.  The pull toward the
    // day open prevents mock prices from drifting unrealistically fast.
    const distanceFromOpen = (stock.price - stock.dayOpen) / stock.dayOpen;
    const shock = (Math.random() - 0.5) * 0.0006;
    stock.momentum = Math.max(-0.0012, Math.min(0.0012, stock.momentum * 0.72 + shock - distanceFromOpen * 0.025));
    const nextPrice = round(Math.max(1, stock.price * (1 + stock.momentum)));
    const upperCircuit = round(stock.dayOpen * 1.1);
    const lowerCircuit = round(stock.dayOpen * 0.9);
    if (nextPrice >= upperCircuit) { stock.price = upperCircuit; stock.circuitStatus = 'UPPER_CIRCUIT'; }
    else if (nextPrice <= lowerCircuit) { stock.price = lowerCircuit; stock.circuitStatus = 'LOWER_CIRCUIT'; }
    else stock.price = nextPrice;
    const series = candles.get(stock.symbol);
    const timestamp = Math.floor(Date.now() / CANDLE_INTERVAL_MS) * CANDLE_INTERVAL_MS;
    const currentCandle = series.at(-1);
    if (currentCandle?.timestamp === timestamp) {
      currentCandle.close = stock.price;
      currentCandle.high = Math.max(currentCandle.high, stock.price);
      currentCandle.low = Math.min(currentCandle.low, stock.price);
    } else {
      series.push({ open, close: stock.price, high: stock.price, low: stock.price, timestamp });
    }
    if (series.length > 50) series.shift();
  }
  return getMarket();
}
