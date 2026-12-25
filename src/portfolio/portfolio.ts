import type { Fill, Position, PortfolioSnapshot, Quote, TradingMode } from "../types.js";
import { createId } from "../utils/ids.js";

export class Portfolio {
  cash: number;
  positions: Position[];
  fills: Fill[];

  constructor(
    private readonly mode: TradingMode,
    cash: number,
    positions: Position[] = [],
    fills: Fill[] = [],
  ) {
    this.cash = cash;
    this.positions = positions;
    this.fills = fills;
  }

  openPositions(): Position[] {
    return this.positions.filter((position) => position.status === "open");
  }

  markPrice(mint: string, quotes: Map<string, Quote>): number | undefined {
    return quotes.get(mint)?.priceUsd;
  }

  equity(quotes: Map<string, Quote>): number {
    const inventory = this.openPositions().reduce((sum, position) => {
      const price = quotes.get(position.mint)?.priceUsd ?? position.entryPrice;
      return sum + position.quantity * price;
    }, 0);
    return this.cash + inventory;
  }

  unrealizedPnl(quotes: Map<string, Quote>): number {
    return this.openPositions().reduce((sum, position) => {
      const price = quotes.get(position.mint)?.priceUsd ?? position.entryPrice;
      return sum + (price - position.entryPrice) * position.quantity;
    }, 0);
  }

  realizedPnl(): number {
    return this.positions
      .filter((position) => position.status === "closed")
      .reduce((sum, position) => sum + (position.realizedPnl ?? 0), 0);
  }

  snapshot(quotes: Map<string, Quote>, peakEquity: number, dayStartEquity: number): PortfolioSnapshot {
    const equity = this.equity(quotes);
    return {
      mode: this.mode,
      cash: this.cash,
      equity,
      unrealizedPnl: this.unrealizedPnl(quotes),
      realizedPnl: this.realizedPnl(),
      dailyPnl: equity - dayStartEquity,
      drawdownPct: peakEquity > 0 ? (peakEquity - equity) / peakEquity : 0,
      openPositions: this.openPositions().length,
      updatedAt: Date.now(),
    };
  }

  applyBuy(input: {
    mint: string;
    symbol: string;
    quantity: number;
    price: number;
    quoteAmount: number;
    feeQuote: number;
    stopLoss: number;
    takeProfit: number;
    strategy: Position["strategy"];
    slippageBps: number;
    txSignature?: string;
  }): { position: Position; fill: Fill } {
    const cost = input.quoteAmount + input.feeQuote;
    if (cost > this.cash + 1e-9) {
      throw new Error("Insufficient cash for buy");
    }

    this.cash -= cost;
    const position: Position = {
      id: createId("pos"),
      mint: input.mint,
      symbol: input.symbol,
      status: "open",
      quantity: input.quantity,
      entryPrice: input.price,
      entryQuote: input.quoteAmount,
      entryTime: Date.now(),
      stopLoss: input.stopLoss,
      takeProfit: input.takeProfit,
      strategy: input.strategy,
      feesQuote: input.feeQuote,
    };
    if (input.txSignature) position.txSignature = input.txSignature;
    const fill: Fill = {
      id: createId("fill"),
      positionId: position.id,
      mint: input.mint,
      symbol: input.symbol,
      side: "buy",
      quantity: input.quantity,
      price: input.price,
      quoteAmount: input.quoteAmount,
      feeQuote: input.feeQuote,
      slippageBps: input.slippageBps,
      mode: this.mode,
      timestamp: Date.now(),
    };
    if (input.txSignature) fill.txSignature = input.txSignature;
    this.positions.push(position);
    this.fills.push(fill);
    return { position, fill };
  }

  applySell(input: {
    positionId: string;
    price: number;
    feeQuote: number;
    slippageBps: number;
    txSignature?: string;
  }): { position: Position; fill: Fill } {
    const position = this.positions.find((item) => item.id === input.positionId && item.status === "open");
    if (!position) {
      throw new Error(`Open position ${input.positionId} not found`);
    }

    const quoteAmount = position.quantity * input.price;
    this.cash += quoteAmount - input.feeQuote;
    position.status = "closed";
    position.exitPrice = input.price;
    position.exitTime = Date.now();
    position.feesQuote = (position.feesQuote ?? 0) + input.feeQuote;
    position.realizedPnl = quoteAmount - position.entryQuote - (position.feesQuote ?? 0);
    if (input.txSignature) position.txSignature = input.txSignature;

    const fill: Fill = {
      id: createId("fill"),
      positionId: position.id,
      mint: position.mint,
      symbol: position.symbol,
      side: "sell",
      quantity: position.quantity,
      price: input.price,
      quoteAmount,
      feeQuote: input.feeQuote,
      slippageBps: input.slippageBps,
      mode: this.mode,
      timestamp: Date.now(),
    };
    if (input.txSignature) fill.txSignature = input.txSignature;
    this.fills.push(fill);
    return { position, fill };
  }
}
