import type { AiAnalyst } from "../ai/analyst.js";
import type { RuntimeConfig } from "../config/index.js";
import type { Strategy, StrategyName } from "../types.js";
import { AiHybridStrategy } from "./aiHybrid.js";
import { BreakoutStrategy } from "./breakout.js";
import { MeanReversionStrategy } from "./meanReversion.js";
import { TrendStrategy } from "./trend.js";

export function createStrategies(config: RuntimeConfig, analyst: AiAnalyst) {
  const trend = new TrendStrategy(config.strategyParams.trend);
  const meanReversion = new MeanReversionStrategy(config.strategyParams.meanReversion);
  const breakout = new BreakoutStrategy(config.strategyParams.breakout);
  const hybrid = new AiHybridStrategy(
    config.strategyParams.aiHybrid,
    trend,
    meanReversion,
    breakout,
    analyst,
  );

  const registry: Record<StrategyName, Strategy | AiHybridStrategy> = {
    trend,
    "mean-reversion": meanReversion,
    breakout,
    "ai-hybrid": hybrid,
  };

  return { trend, meanReversion, breakout, hybrid, registry };
}
