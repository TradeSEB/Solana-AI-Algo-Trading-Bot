import type { RuntimeConfig } from "../config/index.js";
import { PaperBroker } from "../execution/paper.js";
import { snapshotIndicators } from "../indicators/index.js";
import { Portfolio } from "../portfolio/portfolio.js";
import { RiskManager } from "../risk/manager.js";
import { BreakoutStrategy } from "../strategies/breakout.js";
import { MeanReversionStrategy } from "../strategies/meanReversion.js";
import { TrendStrategy } from "../strategies/trend.js";
import type { BotState, Candle, Quote, Strategy, TokenInfo } from "../types.js";
import { utcDayStamp } from "../utils/math.js";

export interface BacktestResult {
  trades: number;
  wins: number;
  losses: number;
  winRate: number;
  endingEquity: number;
  returnPct: number;
  maxDrawdownPct: number;
  profitFactor: number;
}

export function runBacktest(input: {
  config: RuntimeConfig;
  token: TokenInfo;
  candles: Candle[];
  strategy?: Strategy;
}): BacktestResult {
  const strategy =
    input.strategy ??
    (input.config.strategy === "mean-reversion"
      ? new MeanReversionStrategy(input.config.strategyParams.meanReversion)
      : input.config.strategy === "breakout"
        ? new BreakoutStrategy(input.config.strategyParams.breakout)
        : new TrendStrategy(input.config.strategyParams.trend));

  const portfolio = new Portfolio("paper", input.config.env.STARTING_CAPITAL);
  const broker = new PaperBroker(input.config, portfolio);
  const risk = new RiskManager(input.config);
  const quotes = new Map<string, Quote>();
  let peak = input.config.env.STARTING_CAPITAL;
  let maxDrawdownPct = 0;
  const state: BotState = {
    startedAt: input.candles[0]?.timestamp ?? Date.now(),
    lastLoopAt: Date.now(),
    halted: false,
    consecutiveLosses: 0,
    cooldownUntil: 0,
    peakEquity: peak,
    dayStartEquity: input.config.env.STARTING_CAPITAL,
    dayStamp: utcDayStamp(),
  };

  for (let i = 35; i < input.candles.length; i += 1) {
    const window = input.candles.slice(0, i + 1);
    const candle = window[window.length - 1];
    if (!candle) continue;

    const quote: Quote = {
      mint: input.token.mint,
      symbol: input.token.symbol,
      priceUsd: candle.close,
      timestamp: candle.timestamp,
      source: "backtest",
    };
    quotes.set(input.token.mint, quote);

    for (const position of portfolio.openPositions()) {
      const exit = risk.shouldExit(position, candle.close);
      const signal = strategy.evaluate({
        token: input.token,
        candles: window,
        indicators: snapshotIndicators(window),
        quote,
        now: candle.timestamp,
      });
      if (exit.exit || signal.action === "sell") {
        broker.sell({ positionId: position.id, quote });
      }
    }

    const signal = strategy.evaluate({
      token: input.token,
      candles: window,
      indicators: snapshotIndicators(window),
      quote,
      now: candle.timestamp,
    });

    const equity = portfolio.equity(quotes);
    peak = Math.max(peak, equity);
    maxDrawdownPct = Math.max(maxDrawdownPct, (peak - equity) / peak);
    state.peakEquity = peak;

    const decision = risk.evaluateEntry({
      signal,
      cash: portfolio.cash,
      equity,
      openPositions: portfolio.openPositions(),
      state,
      now: candle.timestamp,
    });

    if (decision.allowed) {
      broker.buy({
        token: input.token,
        quote,
        quoteSize: decision.quoteSize,
        stopLossPct: signal.stopLossPct,
        takeProfitPct: signal.takeProfitPct,
        strategy: signal.strategy,
      });
    }
  }

  const last = input.candles[input.candles.length - 1];
  if (last) {
    const quote: Quote = {
      mint: input.token.mint,
      symbol: input.token.symbol,
      priceUsd: last.close,
      timestamp: last.timestamp,
      source: "backtest",
    };
    quotes.set(input.token.mint, quote);
    for (const position of portfolio.openPositions()) {
      broker.sell({ positionId: position.id, quote });
    }
  }

  const closed = portfolio.positions.filter((position) => position.status === "closed");
  const wins = closed.filter((position) => (position.realizedPnl ?? 0) > 0);
  const losses = closed.filter((position) => (position.realizedPnl ?? 0) <= 0);
  const grossProfit = wins.reduce((sum, position) => sum + (position.realizedPnl ?? 0), 0);
  const grossLoss = Math.abs(losses.reduce((sum, position) => sum + (position.realizedPnl ?? 0), 0));
  const endingEquity = portfolio.equity(quotes);

  return {
    trades: closed.length,
    wins: wins.length,
    losses: losses.length,
    winRate: closed.length ? wins.length / closed.length : 0,
    endingEquity,
    returnPct: (endingEquity - input.config.env.STARTING_CAPITAL) / input.config.env.STARTING_CAPITAL,
    maxDrawdownPct,
    profitFactor: grossLoss === 0 ? grossProfit : grossProfit / grossLoss,
  };
}
