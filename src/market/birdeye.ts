import type { RuntimeConfig } from "../config/index.js";
import type { Candle } from "../types.js";
import { fetchJson } from "./http.js";

interface BirdeyeOhlcvResponse {
  data?: {
    items?: Array<{
      unixTime: number;
      o: number;
      h: number;
      l: number;
      c: number;
      v: number;
    }>;
  };
}

export class BirdeyeClient {
  constructor(private readonly config: RuntimeConfig) {}

  enabled(): boolean {
    return Boolean(this.config.env.BIRDEYE_API_KEY);
  }

  async getCandles(mint: string, interval = "1m", limit = 120): Promise<Candle[]> {
    if (!this.config.env.BIRDEYE_API_KEY) return [];

    const to = Math.floor(Date.now() / 1000);
    const from = to - limit * 60;
    const url =
      `${this.config.env.BIRDEYE_URL}/defi/ohlcv?address=${mint}` +
      `&type=${interval}&time_from=${from}&time_to=${to}`;

    const payload = await fetchJson<BirdeyeOhlcvResponse>(url, {
      headers: {
        "X-API-KEY": this.config.env.BIRDEYE_API_KEY,
        "x-chain": "solana",
      },
    });

    return (payload.data?.items ?? []).map((item) => ({
      timestamp: item.unixTime * 1000,
      open: item.o,
      high: item.h,
      low: item.l,
      close: item.c,
      volume: item.v,
    }));
  }
}
