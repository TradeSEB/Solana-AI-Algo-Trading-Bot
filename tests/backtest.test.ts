import { describe, expect, it } from "vitest";
import { generateSyntheticCandles } from "../src/backtest/csv.js";
import { runBacktest } from "../src/backtest/engine.js";
import type { RuntimeConfig } from "../src/config/index.js";

const config = {
  env: {
    STARTING_CAPITAL: 1000,
    MIN_CONFIDENCE: 0.55,
    MAX_OPEN_POSITIONS: 1,
    DAILY_LOSS_LIMIT_PCT: 0.5,
    MAX_DRAWDOWN_PCT: 0.5,
    RISK_PER_TRADE_PCT: 0.02,
    MAX_POSITION_PCT: 0.2,
    SLIPPAGE_BPS: 20,
  },
  strategy: "trend",
  strategyParams: {
    trend: { fastEma: 12, slowEma: 26, rsiPeriod: 14, rsiMin: 45, rsiMax: 70 },
    meanReversion: { bbPeriod: 20, bbStd: 2, rsiPeriod: 14, rsiOversold: 30, rsiOverbought: 70 },
    breakout: { lookback: 20, atrPeriod: 14, atrMultiplier: 1.2, volumeMultiplier: 1.4 },
    aiHybrid: { weights: { trend: 0.35, meanReversion: 0.2, breakout: 0.25, ai: 0.2 } },
  },
} as RuntimeConfig;

describe("backtest", () => {
  it("runs on synthetic candles and returns performance stats", () => {
    const candles = generateSyntheticCandles(180, 100);
    const result = runBacktest({
      config,
      token: { symbol: "SOL", mint: "mint", decimals: 9 },
      candles,
    });
    expect(result.endingEquity).toBeGreaterThan(0);
    expect(result.trades).toBeGreaterThanOrEqual(0);
    expect(result.maxDrawdownPct).toBeGreaterThanOrEqual(0);
  });
});
