import { describe, expect, it } from "vitest";
import { RiskManager } from "../src/risk/manager.js";
import type { RuntimeConfig } from "../src/config/index.js";
import type { BotState, Signal } from "../src/types.js";

const config = {
  env: {
    MIN_CONFIDENCE: 0.62,
    MAX_OPEN_POSITIONS: 2,
    DAILY_LOSS_LIMIT_PCT: 0.05,
    MAX_DRAWDOWN_PCT: 0.12,
    RISK_PER_TRADE_PCT: 0.01,
    MAX_POSITION_PCT: 0.15,
  },
} as RuntimeConfig;

const state: BotState = {
  startedAt: Date.now(),
  lastLoopAt: Date.now(),
  halted: false,
  consecutiveLosses: 0,
  cooldownUntil: 0,
  peakEquity: 1000,
  dayStartEquity: 1000,
  dayStamp: "2026-12-22",
};

const buy: Signal = {
  id: "sig_1",
  mint: "mint",
  symbol: "SOL",
  action: "buy",
  confidence: 0.8,
  strategy: "trend",
  reason: "test",
  stopLossPct: 0.02,
  takeProfitPct: 0.04,
  timestamp: Date.now(),
};

describe("RiskManager", () => {
  const risk = new RiskManager(config);

  it("sizes a valid entry", () => {
    const decision = risk.evaluateEntry({
      signal: buy,
      cash: 1000,
      equity: 1000,
      openPositions: [],
      state,
      now: Date.now(),
    });
    expect(decision.allowed).toBe(true);
    expect(decision.quoteSize).toBeGreaterThan(5);
    expect(decision.quoteSize).toBeLessThanOrEqual(150);
  });

  it("rejects low confidence", () => {
    const decision = risk.evaluateEntry({
      signal: { ...buy, confidence: 0.4 },
      cash: 1000,
      equity: 1000,
      openPositions: [],
      state,
      now: Date.now(),
    });
    expect(decision.allowed).toBe(false);
  });

  it("exits on stop loss", () => {
    const result = risk.shouldExit(
      {
        id: "pos",
        mint: "mint",
        symbol: "SOL",
        status: "open",
        quantity: 1,
        entryPrice: 100,
        entryQuote: 100,
        entryTime: Date.now(),
        stopLoss: 97,
        takeProfit: 106,
        strategy: "trend",
      },
      96.5,
    );
    expect(result.exit).toBe(true);
    expect(result.reason).toContain("stop loss");
  });
});
