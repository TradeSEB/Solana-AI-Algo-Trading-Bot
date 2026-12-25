import type { RuntimeConfig } from "../config/index.js";
import type { BotState, Position, Signal, TokenSafetyReport } from "../types.js";
import { clamp } from "../utils/math.js";

export interface RiskDecision {
  allowed: boolean;
  reason: string;
  quoteSize: number;
}

export class RiskManager {
  constructor(private readonly config: RuntimeConfig) {}

  evaluateEntry(input: {
    signal: Signal;
    cash: number;
    equity: number;
    openPositions: Position[];
    state: BotState;
    safety?: TokenSafetyReport;
    now: number;
  }): RiskDecision {
    if (input.state.halted) {
      return { allowed: false, reason: input.state.haltReason ?? "bot is halted", quoteSize: 0 };
    }
    if (input.now < input.state.cooldownUntil) {
      return { allowed: false, reason: "cooldown after consecutive losses", quoteSize: 0 };
    }
    if (input.signal.action !== "buy") {
      return { allowed: false, reason: "signal is not a buy", quoteSize: 0 };
    }
    if (input.signal.confidence < this.config.env.MIN_CONFIDENCE) {
      return { allowed: false, reason: "confidence below threshold", quoteSize: 0 };
    }
    if (input.openPositions.length >= this.config.env.MAX_OPEN_POSITIONS) {
      return { allowed: false, reason: "max open positions reached", quoteSize: 0 };
    }
    if (input.openPositions.some((position) => position.mint === input.signal.mint)) {
      return { allowed: false, reason: "position already open for token", quoteSize: 0 };
    }
    if (input.safety && !input.safety.safe) {
      return { allowed: false, reason: `token safety failed: ${input.safety.reasons.join(", ")}`, quoteSize: 0 };
    }

    const dailyLoss = (input.state.dayStartEquity - input.equity) / Math.max(input.state.dayStartEquity, 1e-9);
    if (dailyLoss >= this.config.env.DAILY_LOSS_LIMIT_PCT) {
      return { allowed: false, reason: "daily loss limit reached", quoteSize: 0 };
    }

    const drawdown = (input.state.peakEquity - input.equity) / Math.max(input.state.peakEquity, 1e-9);
    if (drawdown >= this.config.env.MAX_DRAWDOWN_PCT) {
      return { allowed: false, reason: "max drawdown reached", quoteSize: 0 };
    }

    const riskBudget = input.equity * this.config.env.RISK_PER_TRADE_PCT;
    const stop = Math.max(input.signal.stopLossPct, 0.005);
    const sizedByRisk = riskBudget / stop;
    const sizedByCap = input.equity * this.config.env.MAX_POSITION_PCT;
    const quoteSize = clamp(Math.min(sizedByRisk, sizedByCap, input.cash * 0.98), 0, input.cash);

    if (quoteSize < 5) {
      return { allowed: false, reason: "position size too small", quoteSize: 0 };
    }

    return { allowed: true, reason: "risk checks passed", quoteSize };
  }

  shouldExit(position: Position, price: number): { exit: boolean; reason: string } {
    if (price <= position.stopLoss) {
      return { exit: true, reason: "stop loss hit" };
    }
    if (price >= position.takeProfit) {
      return { exit: true, reason: "take profit hit" };
    }
    return { exit: false, reason: "hold" };
  }
}
