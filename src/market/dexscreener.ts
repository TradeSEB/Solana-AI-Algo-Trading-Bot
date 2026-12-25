import type { RuntimeConfig } from "../config/index.js";
import type { PairStats } from "../types.js";
import { fetchJson } from "./http.js";

interface DexScreenerPair {
  chainId: string;
  dexId: string;
  pairAddress: string;
  liquidity?: { usd?: number };
  volume?: { h24?: number };
  priceChange?: { h24?: number };
  baseToken?: { address?: string };
  quoteToken?: { address?: string };
}

interface DexScreenerResponse {
  pairs?: DexScreenerPair[] | null;
}

export class DexScreenerClient {
  constructor(private readonly config: RuntimeConfig) {}

  async getPairStats(mint: string): Promise<PairStats | undefined> {
    const payload = await fetchJson<DexScreenerResponse>(
      `${this.config.env.DEXSCREENER_URL}/${mint}`,
    );
    const pairs = (payload.pairs ?? []).filter((pair) => pair.chainId === "solana");
    if (pairs.length === 0) return undefined;

    const best = [...pairs].sort(
      (a, b) => (b.liquidity?.usd ?? 0) - (a.liquidity?.usd ?? 0),
    )[0];
    if (!best) return undefined;

    return {
      mint,
      liquidityUsd: best.liquidity?.usd ?? 0,
      volume24hUsd: best.volume?.h24 ?? 0,
      priceChange24hPct: best.priceChange?.h24 ?? 0,
      pairAddress: best.pairAddress,
      dexId: best.dexId,
    };
  }
}
