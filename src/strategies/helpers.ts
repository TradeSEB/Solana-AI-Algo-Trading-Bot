import type { Signal, SignalAction, StrategyContext, StrategyName } from "../types.js";
import { createId } from "../utils/ids.js";
import { clamp } from "../utils/math.js";

export function makeSignal(
  ctx: StrategyContext,
  strategy: StrategyName,
  action: SignalAction,
  confidence: number,
  reason: string,
  stopLossPct: number,
  takeProfitPct: number,
  features?: Record<string, number>,
): Signal {
  const signal: Signal = {
    id: createId("sig"),
    mint: ctx.token.mint,
    symbol: ctx.token.symbol,
    action,
    confidence: clamp(confidence, 0, 1),
    strategy,
    reason,
    stopLossPct,
    takeProfitPct,
    timestamp: ctx.now,
  };
  if (features) signal.features = features;
  return signal;
}

export function hold(ctx: StrategyContext, strategy: StrategyName, reason: string): Signal {
  return makeSignal(ctx, strategy, "hold", 0.5, reason, 0.02, 0.04);
}
