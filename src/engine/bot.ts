import type { Connection, Keypair } from "@solana/web3.js";
import { getSolBalance, getTokenBalance } from "../chain/balances.js";
import { inspectMint, evaluateTokenSafety } from "../chain/tokens.js";
import type { RuntimeConfig } from "../config/index.js";
import { LiveBroker } from "../execution/live.js";
import { PaperBroker } from "../execution/paper.js";
import { snapshotIndicators } from "../indicators/index.js";
import { BirdeyeClient } from "../market/birdeye.js";
import { CandleBook } from "../market/candles.js";
import { DexScreenerClient } from "../market/dexscreener.js";
import { JupiterClient } from "../market/jupiter.js";
import { AlertService } from "../monitoring/alerts.js";
import { Metrics } from "../monitoring/metrics.js";
import { Portfolio } from "../portfolio/portfolio.js";
import { RiskManager } from "../risk/manager.js";
import { StateStore } from "../storage/store.js";
import { createStrategies } from "../strategies/index.js";
import type { BotState, PairStats, Quote, TokenInfo } from "../types.js";
import type { Logger } from "../utils/logger.js";
import { utcDayStamp } from "../utils/math.js";
import { sleep } from "../utils/retry.js";

export class TradingBot {
  private readonly store: StateStore;
  private readonly portfolio: Portfolio;
  private readonly candles: CandleBook;
  private readonly jupiter: JupiterClient;
  private readonly dex: DexScreenerClient;
  private readonly birdeye: BirdeyeClient;
  private readonly risk: RiskManager;
  private readonly alerts: AlertService;
  private readonly metrics = new Metrics();
  private readonly quotes = new Map<string, Quote>();
  private readonly pairs = new Map<string, PairStats>();
  private botState: BotState;
  private running = false;
  private paper?: PaperBroker;
  private live?: LiveBroker;
  private readonly hybrid;
  private readonly strategies;
  private readonly wallet?: Keypair;

  constructor(
    private readonly config: RuntimeConfig,
    private readonly logger: Logger,
    private readonly connection: Connection,
    wallet?: Keypair,
  ) {
    this.store = new StateStore(config.stateDir, config.mode, config.env.STARTING_CAPITAL);
    const persisted = this.store.load();
    this.portfolio = new Portfolio(config.mode, persisted.cash, persisted.positions, persisted.fills);
    this.botState = persisted.bot;
    this.candles = new CandleBook(config.env.CANDLE_INTERVAL_MS, config.env.CANDLE_LOOKBACK);
    this.jupiter = new JupiterClient(config);
    this.dex = new DexScreenerClient(config);
    this.birdeye = new BirdeyeClient(config);
    this.risk = new RiskManager(config);
    this.alerts = new AlertService(config, logger);

    const llm = new LlmAnalyst(config, logger);
    const analyst = new AiAnalyst(llm);
    this.strategies = createStrategies(config, analyst);
    this.hybrid = this.strategies.hybrid;
    if (wallet) this.wallet = wallet;

    if (config.mode === "paper") {
      this.paper = new PaperBroker(config, this.portfolio);
    } else {
      if (!wallet) throw new Error("Live mode requires a wallet");
      this.live = new LiveBroker(config, connection, this.jupiter, wallet, this.portfolio, logger);
    }
  }

  getStatus() {
    return {
      mode: this.config.mode,
      strategy: this.config.strategy,
      running: this.running,
      bot: this.botState,
      portfolio: this.portfolio.snapshot(
        this.quotes,
        this.botState.peakEquity,
        this.botState.dayStartEquity,
      ),
      positions: this.portfolio.openPositions(),
      metrics: this.metrics.snapshot(),
      watchlist: this.config.watchlist.map((token) => token.symbol),
    };
  }

  async start(): Promise<void> {
    this.running = true;
    this.logger.info({ mode: this.config.mode, strategy: this.config.strategy }, "bot started");
    await this.alerts.send(`Bot started in ${this.config.mode} mode using ${this.config.strategy}`);
    await this.syncLiveBalances();
    await this.warmup();

    while (this.running) {
      try {
        await this.loopOnce();
      } catch (error) {
        this.metrics.errors += 1;
        this.metrics.lastError = error instanceof Error ? error.message : String(error);
        this.logger.error({ err: error }, "loop failed");
      }
      await sleep(this.config.env.POLL_INTERVAL_MS);
    }
  }

  async stop(reason = "shutdown"): Promise<void> {
    this.running = false;
    this.persist();
    this.logger.info({ reason }, "bot stopped");
    await this.alerts.send(`Bot stopped: ${reason}`);
  }

  private async warmup(): Promise<void> {
    if (!this.birdeye.enabled()) return;
    for (const token of this.config.watchlist) {
      try {
        const history = await this.birdeye.getCandles(token.mint, "1m", this.config.env.CANDLE_LOOKBACK);
        if (history.length > 0) {
          this.candles.seed(token.mint, history);
          this.logger.info({ symbol: token.symbol, bars: history.length }, "seeded candles from Birdeye");
        }
      } catch (error) {
        this.logger.warn({ err: error, symbol: token.symbol }, "Birdeye warmup failed");
      }
    }
  }

  private async loopOnce(): Promise<void> {
    this.metrics.loops += 1;
    this.rotateDay();
    await this.refreshMarket();
    await this.manageExits();
    await this.scanEntries();
    this.updateEquityState();
    this.botState.lastLoopAt = Date.now();
    this.persist();
  }

  private rotateDay(): void {
    const stamp = utcDayStamp();
    if (stamp !== this.botState.dayStamp) {
      this.botState.dayStamp = stamp;
      this.botState.dayStartEquity = this.portfolio.equity(this.quotes);
    }
  }

  private async refreshMarket(): Promise<void> {
    const mints = this.config.watchlist.map((token) => token.mint);
    const prices = await this.jupiter.getPrices(mints);
    for (const quote of prices) {
      this.quotes.set(quote.mint, quote);
      const volumeHint = this.pairs.get(quote.mint)?.volume24hUsd ?? 0;
      this.candles.update(quote.mint, quote.priceUsd, Math.max(volumeHint / 1440, 1), quote.timestamp);
    }

    for (const token of this.config.watchlist) {
      try {
        const stats = await this.dex.getPairStats(token.mint);
        if (stats) this.pairs.set(token.mint, stats);
      } catch (error) {
        this.logger.debug({ err: error, symbol: token.symbol }, "pair stats unavailable");
      }
    }
  }

  private async manageExits(): Promise<void> {
    for (const position of this.portfolio.openPositions()) {
      const quote = this.quotes.get(position.mint);
      const token = this.config.watchlist.find((item) => item.mint === position.mint);
      if (!quote || !token) continue;

      const hardExit = this.risk.shouldExit(position, quote.priceUsd);
      let signalExit = false;
      if (this.candles.ready(position.mint, 30)) {
        const signal = await this.evaluate(token);
        signalExit = signal.action === "sell" && signal.confidence >= this.config.env.MIN_CONFIDENCE;
      }

      if (!hardExit.exit && !signalExit) continue;
      const reason = hardExit.exit ? hardExit.reason : "strategy sell signal";
      const result =
        this.config.mode === "paper"
          ? this.paper!.sell({ positionId: position.id, quote })
          : await this.live!.sell({ positionId: position.id, token, quote });

      if (result.success && result.fill) {
        this.metrics.sells += 1;
        const closed = this.portfolio.positions.find((item) => item.id === position.id);
        const pnl = closed?.realizedPnl ?? 0;
        if (pnl < 0) {
          this.botState.consecutiveLosses += 1;
          if (this.botState.consecutiveLosses >= 3) {
            this.botState.cooldownUntil = Date.now() + this.config.env.COOLDOWN_AFTER_LOSS_MS;
          }
        } else {
          this.botState.consecutiveLosses = 0;
        }
        await this.alerts.send(
          `SELL ${position.symbol} @ ${result.fill.price.toFixed(6)} | ${reason} | PnL ${pnl.toFixed(2)}`,
        );
      } else {
        this.metrics.errors += 1;
        this.logger.error({ error: result.error, symbol: position.symbol }, "exit failed");
      }
    }
  }

  private async scanEntries(): Promise<void> {
    for (const token of this.config.watchlist) {
      const quote = this.quotes.get(token.mint);
      if (!quote || !this.candles.ready(token.mint, 30)) continue;

      const signal = await this.evaluate(token);
      this.metrics.signals += 1;
      if (signal.action !== "buy") continue;

      const safety = await this.checkSafety(token);
      const decision = this.risk.evaluateEntry({
        signal,
        cash: this.portfolio.cash,
        equity: this.portfolio.equity(this.quotes),
        openPositions: this.portfolio.openPositions(),
        state: this.botState,
        safety,
        now: Date.now(),
      });

      if (!decision.allowed) {
        this.metrics.rejects += 1;
        this.logger.debug({ symbol: token.symbol, reason: decision.reason }, "entry rejected");
        continue;
      }

      const result =
        this.config.mode === "paper"
          ? this.paper!.buy({
              token,
              quote,
              quoteSize: decision.quoteSize,
              stopLossPct: signal.stopLossPct,
              takeProfitPct: signal.takeProfitPct,
              strategy: signal.strategy,
            })
          : await this.live!.buy({
              token,
              quote,
              quoteSize: decision.quoteSize,
              stopLossPct: signal.stopLossPct,
              takeProfitPct: signal.takeProfitPct,
              strategy: signal.strategy,
            });

      if (result.success && result.fill) {
        this.metrics.buys += 1;
        await this.alerts.send(
          `BUY ${token.symbol} size ${decision.quoteSize.toFixed(2)} @ ${result.fill.price.toFixed(6)} | ${signal.reason}`,
        );
      } else {
        this.metrics.errors += 1;
        this.logger.error({ error: result.error, symbol: token.symbol }, "entry failed");
      }
    }
  }

  private async evaluate(token: TokenInfo) {
    const candles = this.candles.get(token.mint);
    const quote = this.quotes.get(token.mint);
    if (!quote) {
      throw new Error(`Missing quote for ${token.symbol}`);
    }
    const pair = this.pairs.get(token.mint);
    const ctx = {
      token,
      candles,
      indicators: snapshotIndicators(candles),
      quote,
      now: Date.now(),
      ...(pair ? { pair } : {}),
    };

    if (this.config.strategy === "ai-hybrid") {
      return this.hybrid.evaluateAsync(ctx);
    }

    const selected = this.strategies.registry[this.config.strategy];
    return selected.evaluate(ctx);
  }

  private async syncLiveBalances(): Promise<void> {
    if (this.config.mode !== "live" || !this.wallet) return;
    const quoteBalance = await getTokenBalance(
      this.connection,
      this.wallet.publicKey,
      this.config.env.QUOTE_MINT,
      this.config.env.QUOTE_DECIMALS,
    );
    const solBalance = await getSolBalance(this.connection, this.wallet.publicKey);
    this.portfolio.cash = quoteBalance;
    this.logger.info({ quoteBalance, solBalance }, "synced live wallet balances");
    if (solBalance < 0.02) {
      this.logger.warn("SOL balance is low; live swaps may fail to pay fees");
    }
  }

  private async checkSafety(token: TokenInfo) {
    const pair = this.pairs.get(token.mint);
    let mintAuthority: string | null = null;
    let freezeAuthority: string | null = null;

    try {
      const mint = await inspectMint(this.connection, token.mint);
      mintAuthority = mint.mintAuthority;
      freezeAuthority = mint.freezeAuthority;
    } catch (error) {
      this.logger.warn({ err: error, symbol: token.symbol }, "mint inspection failed");
      return evaluateTokenSafety({
        mint: token.mint,
        mintAuthority: "unknown",
        freezeAuthority: "unknown",
        liquidityUsd: pair?.liquidityUsd ?? 0,
        volume24hUsd: pair?.volume24hUsd ?? 0,
        minLiquidityUsd: this.config.env.MIN_LIQUIDITY_USD,
        minVolumeUsd: this.config.env.MIN_VOLUME_24H_USD,
        rejectMintAuthority: this.config.env.REJECT_MINT_AUTHORITY,
        rejectFreezeAuthority: this.config.env.REJECT_FREEZE_AUTHORITY,
      });
    }

    const paperWithoutStats = this.config.mode === "paper" && !pair;
    return evaluateTokenSafety({
      mint: token.mint,
      mintAuthority,
      freezeAuthority,
      liquidityUsd: paperWithoutStats ? this.config.env.MIN_LIQUIDITY_USD : (pair?.liquidityUsd ?? 0),
      volume24hUsd: paperWithoutStats ? this.config.env.MIN_VOLUME_24H_USD : (pair?.volume24hUsd ?? 0),
      minLiquidityUsd: this.config.env.MIN_LIQUIDITY_USD,
      minVolumeUsd: this.config.env.MIN_VOLUME_24H_USD,
      rejectMintAuthority: this.config.env.REJECT_MINT_AUTHORITY,
      rejectFreezeAuthority: this.config.env.REJECT_FREEZE_AUTHORITY,
    });
  }

  private updateEquityState(): void {
    const equity = this.portfolio.equity(this.quotes);
    this.botState.peakEquity = Math.max(this.botState.peakEquity, equity);
    const drawdown = (this.botState.peakEquity - equity) / Math.max(this.botState.peakEquity, 1e-9);
    if (drawdown >= this.config.env.MAX_DRAWDOWN_PCT) {
      this.botState.halted = true;
      this.botState.haltReason = "max drawdown reached";
    }
    const dailyLoss =
      (this.botState.dayStartEquity - equity) / Math.max(this.botState.dayStartEquity, 1e-9);
    if (dailyLoss >= this.config.env.DAILY_LOSS_LIMIT_PCT) {
      this.botState.halted = true;
      this.botState.haltReason = "daily loss limit reached";
    }
  }

  private persist(): void {
    this.store.save({
      cash: this.portfolio.cash,
      positions: this.portfolio.positions,
      fills: this.portfolio.fills,
      bot: this.botState,
    });
  }
}
