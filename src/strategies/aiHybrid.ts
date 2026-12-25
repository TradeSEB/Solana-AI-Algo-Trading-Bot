import type { AiAnalyst } from "../ai/analyst.js";
import type { AppConfigWatchlistFile, Signal, Strategy, StrategyContext } from "../types.js";
import { clamp } from "../utils/math.js";
import { hold, makeSignal } from "./helpers.js";
import type { BreakoutStrategy } from "./breakout.js";
import type { MeanReversionStrategy } from "./meanReversion.js";
import type { TrendStrategy } from "./trend.js";

function signed(signal: Signal): number {
  if (signal.action === "buy") return signal.confidence;
  if (signal.action === "sell") return -signal.confidence;
  return 0;
}

export class AiHybridStrategy implements Strategy {
  readonly name = "ai-hybrid" as const;

  constructor(
    private readonly params: AppConfigWatchlistFile["strategies"]["aiHybrid"],
    private readonly trend: TrendStrategy,
    private readonly meanReversion: MeanReversionStrategy,
    private readonly breakout: BreakoutStrategy,
    private readonly analyst: AiAnalyst,
  ) {}

  evaluate(ctx: StrategyContext): Signal {
    return this.evaluateSync(ctx);
  }

  async evaluateAsync(ctx: StrategyContext): Promise<Signal> {
    if (ctx.candles.length < 30) {
      return hold(ctx, this.name, "warming up candle history");
    }

    const trend = this.trend.evaluate(ctx);
    const mean = this.meanReversion.evaluate(ctx);
    const brk = this.breakout.evaluate(ctx);
    const ai = await this.analyst.analyze({
      symbol: ctx.token.symbol,
      indicators: ctx.indicators,
      quote: ctx.quote,
      ...(ctx.pair ? { pair: ctx.pair } : {}),
    });

    const weights = this.params.weights;
    const aiSigned = ai.actionBias === "buy" ? ai.score : ai.actionBias === "sell" ? -(1 - ai.score) : 0;
    const blended =
      signed(trend) * weights.trend +
      signed(mean) * weights.meanReversion +
      signed(brk) * weights.breakout +
      aiSigned * weights.ai;

    const reasons = [
      `trend=${trend.action}`,
      `mean=${mean.action}`,
      `breakout=${brk.action}`,
      `ai=${ai.actionBias} (${ai.score.toFixed(2)})`,
      ...ai.reasons.slice(0, 3),
    ].join(" | ");

    if (blended >= 0.28) {
      return makeSignal(ctx, this.name, "buy", clamp(0.55 + blended, 0, 0.95), reasons, 0.025, 0.05, ai.features);
    }
    if (blended <= -0.28) {
      return makeSignal(ctx, this.name, "sell", clamp(0.55 + Math.abs(blended), 0, 0.95), reasons, 0.025, 0.05, ai.features);
    }
    return hold(ctx, this.name, reasons);
  }

  private evaluateSync(ctx: StrategyContext): Signal {
    const trend = this.trend.evaluate(ctx);
    const mean = this.meanReversion.evaluate(ctx);
    const brk = this.breakout.evaluate(ctx);
    const blended = signed(trend) * 0.4 + signed(mean) * 0.25 + signed(brk) * 0.35;
    if (blended >= 0.28) {
      return makeSignal(ctx, this.name, "buy", 0.6, "hybrid technical blend", 0.025, 0.05);
    }
    if (blended <= -0.28) {
      return makeSignal(ctx, this.name, "sell", 0.6, "hybrid technical blend", 0.025, 0.05);
    }
    return hold(ctx, this.name, "hybrid technical blend is neutral");
  }
}
