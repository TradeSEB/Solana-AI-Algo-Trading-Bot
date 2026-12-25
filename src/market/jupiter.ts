import type { RuntimeConfig } from "../config/index.js";
import type { Quote, SwapQuote } from "../types.js";
import { fetchJson } from "./http.js";

interface JupiterPriceResponse {
  data?: Record<string, { id: string; price: string } | undefined>;
}

interface JupiterQuoteResponse {
  inputMint: string;
  outputMint: string;
  inAmount: string;
  outAmount: string;
  otherAmountThreshold: string;
  priceImpactPct: string | number;
  slippageBps: number;
}

export class JupiterClient {
  constructor(private readonly config: RuntimeConfig) {}

  async getPrices(mints: string[]): Promise<Quote[]> {
    if (mints.length === 0) return [];
    const url = `${this.config.env.JUPITER_PRICE_URL}?ids=${mints.join(",")}`;
    const payload = await fetchJson<JupiterPriceResponse>(url);
    const now = Date.now();

    return mints.flatMap((mint) => {
      const entry = payload.data?.[mint];
      if (!entry?.price) return [];
      const token = this.config.watchlist.find((item) => item.mint === mint);
      return [
        {
          mint,
          symbol: token?.symbol ?? mint.slice(0, 4),
          priceUsd: Number(entry.price),
          timestamp: now,
          source: "jupiter",
        } satisfies Quote,
      ];
    });
  }

  async getQuote(params: {
    inputMint: string;
    outputMint: string;
    amount: bigint;
    slippageBps?: number;
  }): Promise<SwapQuote> {
    const search = new URLSearchParams({
      inputMint: params.inputMint,
      outputMint: params.outputMint,
      amount: params.amount.toString(),
      slippageBps: String(params.slippageBps ?? this.config.env.SLIPPAGE_BPS),
      restrictIntermediateTokens: "true",
    });

    const raw = await fetchJson<JupiterQuoteResponse>(
      `${this.config.env.JUPITER_QUOTE_URL}?${search.toString()}`,
    );

    return {
      inputMint: raw.inputMint,
      outputMint: raw.outputMint,
      inAmount: raw.inAmount,
      outAmount: raw.outAmount,
      otherAmountThreshold: raw.otherAmountThreshold,
      priceImpactPct: Number(raw.priceImpactPct),
      slippageBps: raw.slippageBps,
      raw,
    };
  }

  async buildSwapTransaction(quote: SwapQuote, userPublicKey: string): Promise<string> {
    const payload = await fetchJson<{ swapTransaction: string }>(this.config.env.JUPITER_SWAP_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        quoteResponse: quote.raw,
        userPublicKey,
        wrapAndUnwrapSol: true,
        dynamicComputeUnitLimit: true,
        prioritizationFeeLamports: this.config.env.PRIORITY_FEE_LAMPORTS,
      }),
    });

    if (!payload.swapTransaction) {
      throw new Error("Jupiter swap response did not include a transaction");
    }
    return payload.swapTransaction;
  }
}
