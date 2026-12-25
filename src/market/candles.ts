import type { Candle } from "../types.js";

export class CandleBook {
  private readonly candles = new Map<string, Candle[]>();

  constructor(
    private readonly intervalMs: number,
    private readonly lookback: number,
  ) {}

  update(mint: string, price: number, volume: number, timestamp = Date.now()): Candle[] {
    const bucket = Math.floor(timestamp / this.intervalMs) * this.intervalMs;
    const series = this.candles.get(mint) ?? [];
    const current = series[series.length - 1];

    if (!current || current.timestamp !== bucket) {
      series.push({
        timestamp: bucket,
        open: price,
        high: price,
        low: price,
        close: price,
        volume,
      });
    } else {
      current.high = Math.max(current.high, price);
      current.low = Math.min(current.low, price);
      current.close = price;
      current.volume += volume;
    }

    const trimmed = series.slice(-this.lookback);
    this.candles.set(mint, trimmed);
    return trimmed;
  }

  seed(mint: string, candles: Candle[]): void {
    this.candles.set(mint, candles.slice(-this.lookback));
  }

  get(mint: string): Candle[] {
    return this.candles.get(mint) ?? [];
  }

  ready(mint: string, minBars: number): boolean {
    return this.get(mint).length >= minBars;
  }
}

export function candlesFromCloses(closes: number[], intervalMs: number, start = Date.now()): Candle[] {
  return closes.map((close, index) => {
    const prev = closes[index - 1] ?? close;
    return {
      timestamp: start + index * intervalMs,
      open: prev,
      high: Math.max(prev, close),
      low: Math.min(prev, close),
      close,
      volume: 1_000 + index * 10,
    };
  });
}
