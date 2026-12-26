import { describe, expect, it } from "vitest";
import { PaperBroker } from "../src/execution/paper.js";
import { Portfolio } from "../src/portfolio/portfolio.js";
import type { RuntimeConfig } from "../src/config/index.js";

const config = {
  env: { SLIPPAGE_BPS: 50 },
} as RuntimeConfig;

describe("paper trading", () => {
  it("opens and closes a position with fees and slippage", () => {
    const portfolio = new Portfolio("paper", 1000);
    const broker = new PaperBroker(config, portfolio);
    const token = { symbol: "SOL", mint: "So11111111111111111111111111111111111111112", decimals: 9 };
    const quote = {
      mint: token.mint,
      symbol: "SOL",
      priceUsd: 100,
      timestamp: Date.now(),
      source: "test",
    };

    const buy = broker.buy({
      token,
      quote,
      quoteSize: 100,
      stopLossPct: 0.02,
      takeProfitPct: 0.04,
      strategy: "trend",
    });
    expect(buy.success).toBe(true);
    expect(portfolio.cash).toBeLessThan(1000);
    expect(portfolio.openPositions()).toHaveLength(1);

    const position = portfolio.openPositions()[0];
    expect(position).toBeDefined();
    const sell = broker.sell({
      positionId: position!.id,
      quote: { ...quote, priceUsd: 110 },
    });
    expect(sell.success).toBe(true);
    expect(portfolio.openPositions()).toHaveLength(0);
    expect(portfolio.realizedPnl()).toBeGreaterThan(0);
  });
});
