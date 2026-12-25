import type { AppConfigWatchlistFile, Strategy, StrategyContext } from "../types.js";
import { last } from "../utils/math.js";
import { hold, makeSignal } from "./helpers.js";

export class BreakoutStrategy implements Strategy {
  readonly name = "breakout" as const;

  constructor(private readonly params: AppConfigWatchlistFile["strategies"]["breakout"]) {}

  evaluate(ctx: StrategyContext) {
    if (ctx.candles.length < this.params.lookback + 2) {
      return hold(ctx, this.name, "insufficient candles for breakout");
    }

    const prior = ctx.candles.slice(-(this.params.lookback + 1), -1);
    const highest = Math.max(...prior.map((candle) => candle.high));
    const lowest = Math.min(...prior.map((candle) => candle.low));
    const current = last(ctx.candles);
    if (!current) return hold(ctx, this.name, "missing current candle");

    const volumeOk = current.volume >= ctx.indicators.volumeSma20 * this.params.volumeMultiplier;
    const atrGate = ctx.indicators.atr14 * this.params.atrMultiplier;

    if (current.close > highest && current.close - highest >= atrGate * 0.15 && volumeOk) {
      return makeSignal(
        ctx,
        this.name,
        "buy",
        0.67,
        `Breakout above ${highest.toFixed(6)} with volume confirmation`,
        0.03,
        0.06,
      );
    }

    if (current.close < lowest && volumeOk) {
      return makeSignal(
        ctx,
        this.name,
        "sell",
        0.65,
        `Breakdown below ${lowest.toFixed(6)} with volume confirmation`,
        0.03,
        0.06,
      );
    }

    return hold(ctx, this.name, "no confirmed breakout");
  }
}
