# Market Watch

A local virtual-stock-trading MVP using Express and persistent JSON storage.

## Run

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

The app starts each new data store with ₹1,00,000 virtual cash. Mock market prices and candlesticks update every three seconds. Runtime records live in `data/market-watch.json`, which is intentionally excluded from version control.

## Vercel note

The application includes a Vercel serverless entry point. On Vercel it uses the writable `/tmp` area, so it can process demo trades without filesystem errors. That area is not durable across serverless instance restarts; use a hosted database or KV store before relying on wallet, portfolio, and order history in production.
