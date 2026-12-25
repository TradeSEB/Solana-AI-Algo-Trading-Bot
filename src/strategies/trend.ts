import type { AppConfigWatchlistFile, Strategy, StrategyContext } from "../types.js";
import { hold, makeSignal } from "./helpers.js";

export class TrendStrategy implements Strategy {
  readonly name = "trend" as const;

  constructor(private readonly params: AppConfigWatchlistFile["strategies"]["trend"]) {}

  evaluate(ctx: StrategyContext) {
    if (ctx.candles.length < this.params.slowEma + 5) {
      return hold(ctx, this.name, "insufficient candles for trend");
    }

    const { ema12, ema26, rsi14, macdHist } = ctx.indicators;
    const bullish = ema12 > ema26 && macdHist > 0 && rsi14 >= this.params.rsiMin && rsi14 <= this.params.rsiMax;
    const bearish = ema12 < ema26 && macdHist < 0 && rsi14 < 45;

    if (bullish) {
      const confidence = 0.58 + Math.min(0.25, (ema12 - ema26) / ema26);
      return makeSignal(
        ctx,
        this.name,
        "buy",
        confidence,
        `EMA trend up, RSI ${rsi14.toFixed(1)}, MACD hist ${macdHist.toFixed(5)}`,
        0.025,
        0.05,
      );
    }

    if (bearish) {
      return makeSignal(
        ctx,
        this.name,
        "sell",
        0.64,
        `EMA trend down, RSI ${rsi14.toFixed(1)}`,
        0.025,
        0.05,
      );
    }

    return hold(ctx, this.name, "trend filters not aligned");
  }
}
