import type { Candle, IndicatorSnapshot } from "../types.js";
import { last, mean, safeDiv, stdev } from "../utils/math.js";

export function sma(values: number[], period: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < values.length; i += 1) {
    if (i + 1 < period) {
      out.push(Number.NaN);
      continue;
    }
    out.push(mean(values.slice(i + 1 - period, i + 1)));
  }
  return out;
}

export function ema(values: number[], period: number): number[] {
  const out: number[] = [];
  const k = 2 / (period + 1);
  let prev = values[0] ?? 0;
  for (let i = 0; i < values.length; i += 1) {
    const value = values[i] ?? prev;
    prev = i === 0 ? value : value * k + prev * (1 - k);
    out.push(i + 1 < period ? Number.NaN : prev);
  }
  return out;
}

export function rsi(values: number[], period = 14): number[] {
  const out: number[] = Array(values.length).fill(Number.NaN);
  if (values.length <= period) return out;

  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i += 1) {
    const change = (values[i] ?? 0) - (values[i - 1] ?? 0);
    if (change >= 0) gain += change;
    else loss -= change;
  }

  let avgGain = gain / period;
  let avgLoss = loss / period;
  out[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);

  for (let i = period + 1; i < values.length; i += 1) {
    const change = (values[i] ?? 0) - (values[i - 1] ?? 0);
    const currentGain = Math.max(change, 0);
    const currentLoss = Math.max(-change, 0);
    avgGain = (avgGain * (period - 1) + currentGain) / period;
    avgLoss = (avgLoss * (period - 1) + currentLoss) / period;
    out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }

  return out;
}

export function macd(values: number[], fast = 12, slow = 26, signalPeriod = 9) {
  const fastEma = ema(values, fast);
  const slowEma = ema(values, slow);
  const line = values.map((_, i) => {
    const a = fastEma[i];
    const b = slowEma[i];
    if (a === undefined || b === undefined || Number.isNaN(a) || Number.isNaN(b)) {
      return Number.NaN;
    }
    return a - b;
  });
  const valid = line.map((value) => (Number.isNaN(value) ? 0 : value));
  const signal = ema(valid, signalPeriod);
  const hist = line.map((value, i) => {
    const sig = signal[i];
    if (Number.isNaN(value) || sig === undefined || Number.isNaN(sig)) return Number.NaN;
    return value - sig;
  });
  return { line, signal, hist };
}

export function bollinger(values: number[], period = 20, stdMultiplier = 2) {
  const middle = sma(values, period);
  const upper: number[] = [];
  const lower: number[] = [];

  for (let i = 0; i < values.length; i += 1) {
    if (i + 1 < period) {
      upper.push(Number.NaN);
      lower.push(Number.NaN);
      continue;
    }
    const window = values.slice(i + 1 - period, i + 1);
    const deviation = stdev(window);
    const mid = middle[i] ?? 0;
    upper.push(mid + stdMultiplier * deviation);
    lower.push(mid - stdMultiplier * deviation);
  }

  return { upper, middle, lower };
}

export function atr(candles: Candle[], period = 14): number[] {
  const ranges: number[] = candles.map((candle, i) => {
    if (i === 0) return candle.high - candle.low;
    const prevClose = candles[i - 1]?.close ?? candle.close;
    return Math.max(
      candle.high - candle.low,
      Math.abs(candle.high - prevClose),
      Math.abs(candle.low - prevClose),
    );
  });
  return ema(ranges, period);
}

export function vwap(candles: Candle[]): number[] {
  let cumulativePv = 0;
  let cumulativeVolume = 0;
  return candles.map((candle) => {
    const typical = (candle.high + candle.low + candle.close) / 3;
    const volume = Math.max(candle.volume, 1e-9);
    cumulativePv += typical * volume;
    cumulativeVolume += volume;
    return safeDiv(cumulativePv, cumulativeVolume, typical);
  });
}

function finiteOr(value: number | undefined, fallback: number): number {
  return value === undefined || Number.isNaN(value) ? fallback : value;
}

export function snapshotIndicators(candles: Candle[]): IndicatorSnapshot {
  const closes = candles.map((candle) => candle.close);
  const volumes = candles.map((candle) => candle.volume);
  const close = last(closes) ?? 0;
  const macdValues = macd(closes);
  const bands = bollinger(closes);
  const window = closes.slice(-20);

  return {
    sma20: finiteOr(last(sma(closes, 20)), close),
    ema12: finiteOr(last(ema(closes, 12)), close),
    ema26: finiteOr(last(ema(closes, 26)), close),
    rsi14: finiteOr(last(rsi(closes, 14)), 50),
    macd: finiteOr(last(macdValues.line), 0),
    macdSignal: finiteOr(last(macdValues.signal), 0),
    macdHist: finiteOr(last(macdValues.hist), 0),
    bbUpper: finiteOr(last(bands.upper), close),
    bbMiddle: finiteOr(last(bands.middle), close),
    bbLower: finiteOr(last(bands.lower), close),
    atr14: finiteOr(last(atr(candles, 14)), 0),
    vwap: finiteOr(last(vwap(candles)), close),
    volumeSma20: finiteOr(last(sma(volumes, 20)), last(volumes) ?? 0),
    highest20: window.length ? Math.max(...window) : close,
    lowest20: window.length ? Math.min(...window) : close,
  };
}
