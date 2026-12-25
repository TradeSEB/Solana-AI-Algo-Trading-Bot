import { Connection, Keypair, VersionedTransaction } from "@solana/web3.js";
import type { RuntimeConfig } from "../config/index.js";
import type { JupiterClient } from "../market/jupiter.js";
import type { Portfolio } from "../portfolio/portfolio.js";
import type { ExecutionResult, Quote, TokenInfo } from "../types.js";
import { fromBaseUnits, toBaseUnits } from "../utils/math.js";
import type { Logger } from "../utils/logger.js";
import { withRetry } from "../utils/retry.js";

export class LiveBroker {
  constructor(
    private readonly config: RuntimeConfig,
    private readonly connection: Connection,
    private readonly jupiter: JupiterClient,
    private readonly wallet: Keypair,
    private readonly portfolio: Portfolio,
    private readonly logger: Logger,
  ) {}

  async buy(input: {
    token: TokenInfo;
    quote: Quote;
    quoteSize: number;
    stopLossPct: number;
    takeProfitPct: number;
    strategy: "trend" | "mean-reversion" | "breakout" | "ai-hybrid";
  }): Promise<ExecutionResult> {
    try {
      const amount = toBaseUnits(input.quoteSize, this.config.env.QUOTE_DECIMALS);
      const swapQuote = await this.jupiter.getQuote({
        inputMint: this.config.env.QUOTE_MINT,
        outputMint: input.token.mint,
        amount,
      });

      if (swapQuote.priceImpactPct > 1.5) {
        return { success: false, error: `price impact too high: ${swapQuote.priceImpactPct}%` };
      }

      const signature = await this.sendSwap(swapQuote);
      const quantity = fromBaseUnits(swapQuote.outAmount, input.token.decimals);
      const price = input.quoteSize / Math.max(quantity, 1e-12);
      const { fill } = this.portfolio.applyBuy({
        mint: input.token.mint,
        symbol: input.token.symbol,
        quantity,
        price,
        quoteAmount: input.quoteSize,
        feeQuote: 0,
        stopLoss: price * (1 - input.stopLossPct),
        takeProfit: price * (1 + input.takeProfitPct),
        strategy: input.strategy,
        slippageBps: this.config.env.SLIPPAGE_BPS,
        txSignature: signature,
      });
      return { success: true, fill, txSignature: signature };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error({ err: error, symbol: input.token.symbol }, "live buy failed");
      return { success: false, error: message };
    }
  }

  async sell(input: { positionId: string; token: TokenInfo; quote: Quote }): Promise<ExecutionResult> {
    const position = this.portfolio.openPositions().find((item) => item.id === input.positionId);
    if (!position) return { success: false, error: "position not found" };

    try {
      const amount = toBaseUnits(position.quantity, input.token.decimals);
      const swapQuote = await this.jupiter.getQuote({
        inputMint: input.token.mint,
        outputMint: this.config.env.QUOTE_MINT,
        amount,
      });
      const signature = await this.sendSwap(swapQuote);
      const quoteAmount = fromBaseUnits(swapQuote.outAmount, this.config.env.QUOTE_DECIMALS);
      const price = quoteAmount / Math.max(position.quantity, 1e-12);
      const { fill } = this.portfolio.applySell({
        positionId: position.id,
        price,
        feeQuote: 0,
        slippageBps: this.config.env.SLIPPAGE_BPS,
        txSignature: signature,
      });
      return { success: true, fill, txSignature: signature };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error({ err: error, symbol: input.token.symbol }, "live sell failed");
      return { success: false, error: message };
    }
  }

  private async sendSwap(quote: Awaited<ReturnType<JupiterClient["getQuote"]>>): Promise<string> {
    const encoded = await this.jupiter.buildSwapTransaction(quote, this.wallet.publicKey.toBase58());
    const tx = VersionedTransaction.deserialize(Buffer.from(encoded, "base64"));
    tx.sign([this.wallet]);

    const signature = await withRetry(
      () =>
        this.connection.sendRawTransaction(tx.serialize(), {
          skipPreflight: false,
          maxRetries: 3,
        }),
      { retries: 2, minDelayMs: 500, maxDelayMs: 2_000 },
    );

    const confirmation = await this.connection.confirmTransaction(signature, this.config.env.SOLANA_COMMITMENT);
    if (confirmation.value.err) {
      throw new Error(`transaction failed: ${JSON.stringify(confirmation.value.err)}`);
    }
    return signature;
  }
}
