export type TradingMode = "paper" | "live";
export type Side = "buy" | "sell";
export type SignalAction = "buy" | "sell" | "hold";
export type StrategyName = "trend" | "mean-reversion" | "breakout" | "ai-hybrid";
export type PositionStatus = "open" | "closed";

export interface TokenInfo {
  symbol: string;
  mint: string;
  decimals: number;
}

export interface Candle {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface Quote {
  mint: string;
  symbol: string;
  priceUsd: number;
  timestamp: number;
  source: string;
}

export interface PairStats {
  mint: string;
  liquidityUsd: number;
  volume24hUsd: number;
  priceChange24hPct: number;
  pairAddress?: string;
  dexId?: string;
}

export interface IndicatorSnapshot {
  sma20: number;
  ema12: number;
  ema26: number;
  rsi14: number;
  macd: number;
  macdSignal: number;
  macdHist: number;
  bbUpper: number;
  bbMiddle: number;
  bbLower: number;
  atr14: number;
  vwap: number;
  volumeSma20: number;
  highest20: number;
  lowest20: number;
}

export interface Signal {
  id: string;
  mint: string;
  symbol: string;
  action: SignalAction;
  confidence: number;
  strategy: StrategyName;
  reason: string;
  stopLossPct: number;
  takeProfitPct: number;
  timestamp: number;
  features?: Record<string, number>;
}

export interface Position {
  id: string;
  mint: string;
  symbol: string;
  status: PositionStatus;
  quantity: number;
  entryPrice: number;
  entryQuote: number;
  entryTime: number;
  stopLoss: number;
  takeProfit: number;
  strategy: StrategyName;
  exitPrice?: number;
  exitTime?: number;
  realizedPnl?: number;
  feesQuote?: number;
  txSignature?: string;
}

export interface Fill {
  id: string;
  positionId: string;
  mint: string;
  symbol: string;
  side: Side;
  quantity: number;
  price: number;
  quoteAmount: number;
  feeQuote: number;
  slippageBps: number;
  mode: TradingMode;
  timestamp: number;
  txSignature?: string;
}

export interface PortfolioSnapshot {
  mode: TradingMode;
  cash: number;
  equity: number;
  unrealizedPnl: number;
  realizedPnl: number;
  dailyPnl: number;
  drawdownPct: number;
  openPositions: number;
  updatedAt: number;
}

export interface BotState {
  startedAt: number;
  lastLoopAt: number;
  halted: boolean;
  haltReason?: string;
  consecutiveLosses: number;
  cooldownUntil: number;
  peakEquity: number;
  dayStartEquity: number;
  dayStamp: string;
}

export interface SwapQuote {
  inputMint: string;
  outputMint: string;
  inAmount: string;
  outAmount: string;
  otherAmountThreshold: string;
  priceImpactPct: number;
  slippageBps: number;
  raw: unknown;
}

export interface ExecutionResult {
  success: boolean;
  fill?: Fill;
  error?: string;
  txSignature?: string;
}

export interface TokenSafetyReport {
  mint: string;
  safe: boolean;
  reasons: string[];
  mintAuthority: string | null;
  freezeAuthority: string | null;
  liquidityUsd: number;
  volume24hUsd: number;
}

export interface StrategyContext {
  token: TokenInfo;
  candles: Candle[];
  indicators: IndicatorSnapshot;
  quote: Quote;
  pair?: PairStats;
  now: number;
}

export interface Strategy {
  name: StrategyName;
  evaluate(ctx: StrategyContext): Signal;
}

export interface AppConfigWatchlistFile {
  watchlist: TokenInfo[];
  strategies: {
    trend: {
      fastEma: number;
      slowEma: number;
      rsiPeriod: number;
      rsiMin: number;
      rsiMax: number;
    };
    meanReversion: {
      bbPeriod: number;
      bbStd: number;
      rsiPeriod: number;
      rsiOversold: number;
      rsiOverbought: number;
    };
    breakout: {
      lookback: number;
      atrPeriod: number;
      atrMultiplier: number;
      volumeMultiplier: number;
    };
    aiHybrid: {
      weights: {
        trend: number;
        meanReversion: number;
        breakout: number;
        ai: number;
      };
    };
  };
}
