import type { AppConfigWatchlistFile, Strategy, StrategyContext } from "../types.js";
import { hold, makeSignal } from "./helpers.js";

export class MeanReversionStrategy implements Strategy {
  readonly name = "mean-reversion" as const;

  constructor(private readonly params: AppConfigWatchlistFile["strategies"]["meanReversion"]) {}

  evaluate(ctx: StrategyContext) {
    if (ctx.candles.length < this.params.bbPeriod + 2) {
      return hold(ctx, this.name, "insufficient candles for mean reversion");
    }

    const price = ctx.quote.priceUsd;
    const { bbLower, bbUpper, bbMiddle, rsi14 } = ctx.indicators;

    if (price <= bbLower && rsi14 <= this.params.rsiOversold) {
      const stretch = (bbMiddle - price) / Math.max(bbMiddle, 1e-9);
      return makeSignal(
        ctx,
        this.name,
        "buy",
        0.6 + Math.min(0.25, stretch),
        `Price at lower band with RSI ${rsi14.toFixed(1)}`,
        0.02,
        0.035,
      );
    }

    if (price >= bbUpper && rsi14 >= this.params.rsiOverbought) {
      return makeSignal(
        ctx,
        this.name,
        "sell",
        0.66,
        `Price at upper band with RSI ${rsi14.toFixed(1)}`,
        0.02,
        0.035,
      );
    }

    return hold(ctx, this.name, "no mean-reversion extreme");
  }
}
