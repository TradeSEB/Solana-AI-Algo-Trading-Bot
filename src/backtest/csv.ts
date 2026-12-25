import { readFileSync } from "node:fs";
import type { Candle } from "../types.js";

export function loadCandlesCsv(path: string): Candle[] {
  const raw = readFileSync(path, "utf8").trim();
  const lines = raw.split(/\r?\n/);
  const rows = lines[0]?.toLowerCase().includes("timestamp") ? lines.slice(1) : lines;

  return rows.map((line, index) => {
    const [timestamp, open, high, low, close, volume] = line.split(",");
    if (!timestamp || !open || !high || !low || !close) {
      throw new Error(`Invalid CSV row ${index + 1} in ${path}`);
    }
    return {
      timestamp: Number(timestamp),
      open: Number(open),
      high: Number(high),
      low: Number(low),
      close: Number(close),
      volume: Number(volume ?? 0),
    };
  });
}

export function generateSyntheticCandles(bars = 240, startPrice = 100): Candle[] {
  const candles: Candle[] = [];
  let price = startPrice;
  const start = Date.now() - bars * 60_000;

  for (let i = 0; i < bars; i += 1) {
    const drift = Math.sin(i / 18) * 0.008 + (Math.random() - 0.48) * 0.01;
    const open = price;
    const close = Math.max(0.01, price * (1 + drift));
    const high = Math.max(open, close) * (1 + Math.random() * 0.004);
    const low = Math.min(open, close) * (1 - Math.random() * 0.004);
    candles.push({
      timestamp: start + i * 60_000,
      open,
      high,
      low,
      close,
      volume: 800 + Math.random() * 1200 + (Math.abs(drift) > 0.012 ? 1500 : 0),
    });
    price = close;
  }

  return candles;
}
