import type { PairStats, Quote, IndicatorSnapshot } from "../types.js";
import { clamp } from "../utils/math.js";
import { buildFeatureVector, scoreFeatures } from "./features.js";
import type { LlmAnalyst, LlmVerdict } from "./llm.js";

export interface AiDecision {
  score: number;
  actionBias: "buy" | "sell" | "hold";
  reasons: string[];
  features: Record<string, number>;
  llm?: LlmVerdict;
}

export class AiAnalyst {
  constructor(private readonly llm: LlmAnalyst) {}

  async analyze(input: {
    symbol: string;
    indicators: IndicatorSnapshot;
    quote: Quote;
    pair?: PairStats;
  }): Promise<AiDecision> {
    const features = input.pair
      ? buildFeatureVector(input.indicators, input.quote, input.pair)
      : buildFeatureVector(input.indicators, input.quote);
    const local = scoreFeatures(features);
    const llm = await this.llm.review({
      symbol: input.symbol,
      price: input.quote.priceUsd,
      features,
      localScore: local.score,
      localReasons: local.reasons,
    });

    let score = local.score;
    const reasons = [...local.reasons];

    if (llm) {
      const llmScore = llm.bias === "bullish" ? llm.confidence : llm.bias === "bearish" ? 1 - llm.confidence : 0.5;
      score = clamp(local.score * 0.7 + llmScore * 0.3, 0, 1);
      reasons.push(`LLM ${llm.bias}: ${llm.rationale}`);
    }

    const actionBias = score >= 0.62 ? "buy" : score <= 0.38 ? "sell" : "hold";
    const decision: AiDecision = { score, actionBias, reasons, features };
    if (llm) decision.llm = llm;
    return decision;
  }
}
