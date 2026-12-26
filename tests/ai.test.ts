import { describe, expect, it } from "vitest";
import { buildFeatureVector, scoreFeatures } from "../src/ai/features.js";
import { snapshotIndicators } from "../src/indicators/index.js";
import { candlesFromCloses } from "../src/market/candles.js";
import { evaluateTokenSafety } from "../src/chain/tokens.js";

describe("AI scoring and token safety", () => {
  it("scores constructive trend features as bullish", () => {
    const candles = candlesFromCloses(
      Array.from({ length: 50 }, (_, i) => 20 + i * 0.3),
      60_000,
    );
    const indicators = snapshotIndicators(candles);
    const features = buildFeatureVector(indicators, {
      mint: "mint",
      symbol: "SOL",
      priceUsd: candles[candles.length - 1]?.close ?? 0,
      timestamp: Date.now(),
      source: "test",
    });
    const scored = scoreFeatures(features);
    expect(scored.score).toBeGreaterThan(0.5);
  });

  it("rejects tokens with mint authority and thin liquidity", () => {
    const report = evaluateTokenSafety({
      mint: "mint",
      mintAuthority: "abc",
      freezeAuthority: null,
      liquidityUsd: 1000,
      volume24hUsd: 1000,
      minLiquidityUsd: 50_000,
      minVolumeUsd: 25_000,
      rejectMintAuthority: true,
      rejectFreezeAuthority: true,
    });
    expect(report.safe).toBe(false);
    expect(report.reasons.length).toBeGreaterThan(1);
  });
});
