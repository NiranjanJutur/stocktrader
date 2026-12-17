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

## Scheduled limit orders and statements

Choose **Scheduled limit order** in the order ticket, set a limit price and future execution time, then confirm the order. At the selected time, the system executes a buy only when the live mock price is at or below the limit; a sell only when it is at or above it. Orders that miss the price condition are marked `EXPIRED`.

Use **Download statement** in Transaction history to download executed trades as a CSV file.

## CI/CD

GitHub Actions runs the test suite for `main` and feature branches. Production Vercel deployment runs only after these repository secrets have been set from the intended Vercel account: `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID`.
