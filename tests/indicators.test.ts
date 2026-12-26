import { describe, expect, it } from "vitest";
import { ema, rsi, sma, snapshotIndicators } from "../src/indicators/index.js";
import { candlesFromCloses } from "../src/market/candles.js";

describe("indicators", () => {
  it("computes a simple moving average", () => {
    const values = [1, 2, 3, 4, 5];
    const result = sma(values, 3);
    expect(result[2]).toBeCloseTo(2);
    expect(result[4]).toBeCloseTo(4);
  });

  it("computes EMA after the warmup period", () => {
    const values = Array.from({ length: 30 }, (_, i) => i + 1);
    const result = ema(values, 12);
    expect(Number.isNaN(result[10] ?? Number.NaN)).toBe(true);
    expect(result[29]).toBeGreaterThan(result[20] ?? 0);
  });

  it("returns RSI in a valid range", () => {
    const values = Array.from({ length: 40 }, (_, i) => 100 + Math.sin(i / 3) * 4);
    const result = rsi(values, 14);
    const latest = result[result.length - 1] ?? 0;
    expect(latest).toBeGreaterThanOrEqual(0);
    expect(latest).toBeLessThanOrEqual(100);
  });

  it("builds a full indicator snapshot", () => {
    const candles = candlesFromCloses(
      Array.from({ length: 60 }, (_, i) => 50 + i * 0.2),
      60_000,
    );
    const snap = snapshotIndicators(candles);
    expect(snap.ema12).toBeGreaterThan(snap.ema26);
    expect(snap.rsi14).toBeGreaterThan(50);
    expect(snap.highest20).toBeGreaterThan(snap.lowest20);
  });
});
