import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Vercel makes the deployed bundle read-only. `/tmp` is writable during a
// serverless instance lifetime; local development continues to use `data/`.
const dataDirectory = process.env.VERCEL
  ? path.join('/tmp', 'market-watch')
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../data');
const dataFile = path.join(dataDirectory, 'market-watch.json');
const startingState = {
  cash: 100000,
  realizedProfitLoss: 0,
  holdings: {},
  orders: [],
  transactions: [],
  cashMovements: []
};

export function loadState() {
  fs.mkdirSync(dataDirectory, { recursive: true });
  if (!fs.existsSync(dataFile)) {
    saveState(structuredClone(startingState));
  }
  const state = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
  state.cashMovements ??= [];
  return state;
}

export function saveState(state) {
  fs.mkdirSync(dataDirectory, { recursive: true });
  const temporaryFile = `${dataFile}.tmp`;
  fs.writeFileSync(temporaryFile, JSON.stringify(state, null, 2));
  fs.renameSync(temporaryFile, dataFile);
}

export function resetState() {
  const state = structuredClone(startingState);
  saveState(state);
  return state;
}
