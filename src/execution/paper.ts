import type { RuntimeConfig } from "../config/index.js";
import type { ExecutionResult, Quote, Side, TokenInfo } from "../types.js";
import { bpsToRatio } from "../utils/math.js";
import type { Portfolio } from "../portfolio/portfolio.js";

export class PaperBroker {
  constructor(
    private readonly config: RuntimeConfig,
    private readonly portfolio: Portfolio,
  ) {}

  buy(input: {
    token: TokenInfo;
    quote: Quote;
    quoteSize: number;
    stopLossPct: number;
    takeProfitPct: number;
    strategy: "trend" | "mean-reversion" | "breakout" | "ai-hybrid";
  }): ExecutionResult {
    const slippageBps = this.config.env.SLIPPAGE_BPS;
    const price = input.quote.priceUsd * (1 + bpsToRatio(slippageBps));
    const feeQuote = input.quoteSize * 0.001;
    const quantity = (input.quoteSize - feeQuote) / price;

    try {
      const { fill } = this.portfolio.applyBuy({
        mint: input.token.mint,
        symbol: input.token.symbol,
        quantity,
        price,
        quoteAmount: input.quoteSize - feeQuote,
        feeQuote,
        stopLoss: price * (1 - input.stopLossPct),
        takeProfit: price * (1 + input.takeProfitPct),
        strategy: input.strategy,
        slippageBps,
      });
      return { success: true, fill };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : String(error) };
    }
  }

  sell(input: { positionId: string; quote: Quote }): ExecutionResult {
    const slippageBps = this.config.env.SLIPPAGE_BPS;
    const price = input.quote.priceUsd * (1 - bpsToRatio(slippageBps));
    const position = this.portfolio.openPositions().find((item) => item.id === input.positionId);
    if (!position) {
      return { success: false, error: "position not found" };
    }
    const feeQuote = position.quantity * price * 0.001;

    try {
      const { fill } = this.portfolio.applySell({
        positionId: input.positionId,
        price,
        feeQuote,
        slippageBps,
      });
      return { success: true, fill };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : String(error) };
    }
  }

  sidePrice(side: Side, quote: Quote): number {
    const slip = bpsToRatio(this.config.env.SLIPPAGE_BPS);
    return side === "buy" ? quote.priceUsd * (1 + slip) : quote.priceUsd * (1 - slip);
  }
}
