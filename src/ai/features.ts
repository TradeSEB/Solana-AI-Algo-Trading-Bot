import type { IndicatorSnapshot, PairStats, Quote } from "../types.js";
import { clamp, safeDiv } from "../utils/math.js";

export function buildFeatureVector(
  indicators: IndicatorSnapshot,
  quote: Quote,
  pair?: PairStats,
): Record<string, number> {
  const price = quote.priceUsd;
  const bbWidth = safeDiv(indicators.bbUpper - indicators.bbLower, indicators.bbMiddle);
  const trend = safeDiv(indicators.ema12 - indicators.ema26, indicators.ema26);
  const vwapGap = safeDiv(price - indicators.vwap, indicators.vwap);
  const rangePos = safeDiv(price - indicators.lowest20, indicators.highest20 - indicators.lowest20, 0.5);

  return {
    rsi: indicators.rsi14,
    macdHist: indicators.macdHist,
    trend,
    bbWidth,
    vwapGap,
    rangePos: clamp(rangePos, 0, 1),
    atrPct: safeDiv(indicators.atr14, price),
    volumeRatio: safeDiv(pair?.volume24hUsd ?? 0, Math.max(pair?.liquidityUsd ?? 1, 1)),
    change24h: pair?.priceChange24hPct ?? 0,
  };
}

export function scoreFeatures(features: Record<string, number>): { score: number; reasons: string[] } {
  const reasons: string[] = [];
  let score = 0.5;

  const rsi = features.rsi ?? 50;
  if (rsi < 32) {
    score += 0.12;
    reasons.push("RSI is oversold");
  } else if (rsi > 72) {
    score -= 0.12;
    reasons.push("RSI is overbought");
  } else if (rsi >= 48 && rsi <= 64) {
    score += 0.04;
    reasons.push("RSI is in a constructive band");
  }

  if ((features.macdHist ?? 0) > 0) {
    score += 0.08;
    reasons.push("MACD histogram is positive");
  } else {
    score -= 0.05;
    reasons.push("MACD histogram is negative");
  }

  if ((features.trend ?? 0) > 0.004) {
    score += 0.1;
    reasons.push("fast EMA is above slow EMA");
  } else if ((features.trend ?? 0) < -0.004) {
    score -= 0.1;
    reasons.push("fast EMA is below slow EMA");
  }

  if ((features.vwapGap ?? 0) > 0) {
    score += 0.04;
    reasons.push("price is holding above VWAP");
  }

  if ((features.rangePos ?? 0.5) > 0.85) {
    score -= 0.05;
    reasons.push("price is extended in the 20-bar range");
  } else if ((features.rangePos ?? 0.5) < 0.2) {
    score += 0.05;
    reasons.push("price is near the 20-bar low");
  }

  if ((features.atrPct ?? 0) > 0.06) {
    score -= 0.06;
    reasons.push("volatility is elevated");
  }

  return { score: clamp(score, 0, 1), reasons };
}
