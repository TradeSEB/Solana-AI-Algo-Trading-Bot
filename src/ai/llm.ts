import type { RuntimeConfig } from "../config/index.js";
import type { Logger } from "../utils/logger.js";
import { withTimeout } from "../utils/retry.js";

export interface LlmVerdict {
  bias: "bullish" | "bearish" | "neutral";
  confidence: number;
  rationale: string;
}

export class LlmAnalyst {
  constructor(
    private readonly config: RuntimeConfig,
    private readonly logger: Logger,
  ) {}

  enabled(): boolean {
    return Boolean(this.config.env.LLM_ENABLED && this.config.env.LLM_API_KEY);
  }

  async review(input: {
    symbol: string;
    price: number;
    features: Record<string, number>;
    localScore: number;
    localReasons: string[];
  }): Promise<LlmVerdict | undefined> {
    if (!this.enabled()) return undefined;

    const prompt = [
      "You are a risk-aware Solana spot trading analyst.",
      "Return strict JSON with keys bias, confidence, rationale.",
      "bias must be bullish, bearish, or neutral.",
      "confidence must be a number from 0 to 1.",
      "Do not recommend leverage, wash trading, or illiquid tokens.",
      `Symbol: ${input.symbol}`,
      `Price: ${input.price}`,
      `Local score: ${input.localScore.toFixed(3)}`,
      `Local reasons: ${input.localReasons.join("; ")}`,
      `Features: ${JSON.stringify(input.features)}`,
    ].join("\n");

    try {
      const response = await withTimeout(
        fetch(`${this.config.env.LLM_BASE_URL}/chat/completions`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${this.config.env.LLM_API_KEY}`,
          },
          body: JSON.stringify({
            model: this.config.env.LLM_MODEL,
            temperature: 0.1,
            response_format: { type: "json_object" },
            messages: [
              { role: "system", content: "You produce JSON only." },
              { role: "user", content: prompt },
            ],
          }),
        }),
        this.config.env.LLM_TIMEOUT_MS,
        "LLM request",
      );

      if (!response.ok) {
        throw new Error(`LLM HTTP ${response.status}`);
      }

      const payload = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = payload.choices?.[0]?.message?.content;
      if (!content) throw new Error("LLM returned empty content");
      const parsed = JSON.parse(content) as Partial<LlmVerdict>;
      const bias = parsed.bias === "bullish" || parsed.bias === "bearish" ? parsed.bias : "neutral";
      const confidence = Math.min(1, Math.max(0, Number(parsed.confidence ?? 0.5)));
      return {
        bias,
        confidence,
        rationale: parsed.rationale?.slice(0, 280) ?? "No rationale provided",
      };
    } catch (error) {
      this.logger.warn({ err: error, symbol: input.symbol }, "LLM analyst unavailable; using local score");
      return undefined;
    }
  }
}
