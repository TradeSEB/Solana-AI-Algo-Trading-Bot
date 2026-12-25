export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function round(value: number, digits = 8): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function pctChange(from: number, to: number): number {
  if (from === 0) return 0;
  return (to - from) / from;
}

export function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function stdev(values: number[]): number {
  if (values.length < 2) return 0;
  const avg = mean(values);
  const variance = values.reduce((sum, value) => sum + (value - avg) ** 2, 0) / (values.length - 1);
  return Math.sqrt(variance);
}

export function last<T>(values: T[]): T | undefined {
  return values[values.length - 1];
}

export function safeDiv(numerator: number, denominator: number, fallback = 0): number {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) {
    return fallback;
  }
  return numerator / denominator;
}

export function bpsToRatio(bps: number): number {
  return bps / 10_000;
}

export function toBaseUnits(amount: number, decimals: number): bigint {
  const scaled = Math.floor(amount * 10 ** decimals);
  return BigInt(Math.max(0, scaled));
}

export function fromBaseUnits(amount: bigint | string, decimals: number): number {
  const value = typeof amount === "string" ? BigInt(amount) : amount;
  return Number(value) / 10 ** decimals;
}

export function utcDayStamp(timestamp = Date.now()): string {
  return new Date(timestamp).toISOString().slice(0, 10);
}
