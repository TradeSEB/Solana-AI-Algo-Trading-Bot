# Solana AI Algo Trading Bot

Production-oriented algorithmic trading bot for Solana spot markets. It combines technical strategies, a local AI scoring model, optional LLM review, token safety checks, and Jupiter execution.

**Default mode is paper trading.** Live trading can lose funds. This software is not financial advice.

For technical support, questions, or collaboration opportunities, feel free to contact me at [gmail: summertime6791@gmail.com, telegram: https://t.me/trade_SEB].

## Features

- Paper and live trading modes
- Strategies: trend, mean reversion, breakout, and AI hybrid
- Local feature scoring plus optional OpenAI-compatible LLM analyst
- Risk engine: position sizing, max positions, daily loss limit, max drawdown, cooldown
- Token safety: mint/freeze authority, liquidity, and 24h volume filters
- Jupiter quotes/swaps and DexScreener pair stats
- Optional Birdeye candle warmup
- Stop-loss / take-profit management
- Persistent paper/live state, structured logs, health/status HTTP endpoints
- Telegram alerts
- CSV or synthetic backtests
- Docker support

## Architecture

```
Market data (Jupiter, DexScreener, Birdeye)
        │
        ▼
Candle book + indicators (EMA, RSI, MACD, Bollinger, ATR, VWAP)
        │
        ▼
Strategies + AI analyst ──► signal
        │
        ▼
Risk manager + token safety
        │
        ▼
Paper broker  or  Live Jupiter swap
        │
        ▼
Portfolio, state store, alerts, health server
```

## Requirements

- Node.js 20+
- A Solana RPC URL (paid RPC recommended)
- For live mode: a dedicated wallet private key and USDC/SOL for fees
- Optional: Birdeye API key, LLM API key, Telegram bot

## Setup

```bash
cp .env.example .env
npm install
```

Edit `.env` and `config/default.json`. Keep `TRADING_MODE=paper` until you have reviewed logs and backtests.

## Run

Paper trading:

```bash
npm run paper
```

Without Birdeye history, the bot builds 1-minute candles from live prices. Strategies wait until about 30 bars are available before opening trades.

CLI:

```bash
npx tsx src/cli.ts start --mode paper --strategy ai-hybrid
npx tsx src/cli.ts status
npx tsx src/cli.ts backtest --strategy trend
npx tsx src/cli.ts backtest --file ./data/historical/sol.csv --strategy breakout
```

Health and status:

- `GET http://127.0.0.1:8787/health`
- `GET http://127.0.0.1:8787/status`

## Live trading

Live mode is locked behind two checks:

1. `PRIVATE_KEY` must be set
2. `LIVE_CONFIRM=I_UNDERSTAND_LIVE_TRADING_RISK`

Then:

```bash
npm run build
node dist/cli.js start --mode live
```

Use a dedicated hot wallet with limited capital. Never commit `.env` or key files.

## Configuration

| Variable | Purpose |
| --- | --- |
| `TRADING_MODE` | `paper` or `live` |
| `STRATEGY` | `trend`, `mean-reversion`, `breakout`, `ai-hybrid` |
| `STARTING_CAPITAL` | Paper bankroll in quote units |
| `RISK_PER_TRADE_PCT` | Fraction of equity risked per trade |
| `MAX_POSITION_PCT` | Cap on a single position |
| `MIN_CONFIDENCE` | Minimum signal confidence |
| `SLIPPAGE_BPS` | Swap slippage tolerance |
| `LLM_ENABLED` | Enable optional LLM review |

Watchlist tokens live in `config/default.json`.

## Backtest CSV format

```
timestamp,open,high,low,close,volume
1710000000000,140.1,141.0,139.8,140.7,120034
```

## Docker

```bash
docker compose up --build
```

## Tests

```bash
npm test
npm run typecheck
npm run build
```

## Project layout

```
src/
  ai/            local scoring and optional LLM analyst
  backtest/      historical simulation
  chain/         RPC, wallet, mint inspection
  config/        env validation
  engine/        main trading loop
  execution/     paper and live brokers
  indicators/    technical indicators
  market/        Jupiter, DexScreener, Birdeye, candles
  monitoring/    health, metrics, alerts
  portfolio/     positions, fills, PnL
  risk/          sizing and circuit breakers
  strategies/    trend, mean reversion, breakout, hybrid
  storage/       JSON state persistence
config/default.json
```

## Contact Information

- Gmail: summertime6791@gmail.com
- Telegram: https://t.me/trade_SEB
