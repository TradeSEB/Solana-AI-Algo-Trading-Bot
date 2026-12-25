#!/usr/bin/env node
import { Command } from "commander";
import { resolve } from "node:path";
import { generateSyntheticCandles, loadCandlesCsv } from "./backtest/csv.js";
import { runBacktest } from "./backtest/engine.js";
import { createConnection, pingRpc } from "./chain/connection.js";
import { loadKeypair, publicKeyOf } from "./chain/wallet.js";
import { loadConfig } from "./config/index.js";
import { TradingBot } from "./engine/bot.js";
import { startHealthServer } from "./monitoring/health.js";
import { StateStore } from "./storage/store.js";
import { createLogger } from "./utils/logger.js";

const program = new Command();

program
  .name("solana-bot")
  .description("AI algorithmic trading bot for Solana")
  .version("1.0.0");

program
  .command("start")
  .description("Start the trading loop")
  .option("-m, --mode <mode>", "paper or live")
  .option("-s, --strategy <strategy>", "trend | mean-reversion | breakout | ai-hybrid")
  .action(async (options: { mode?: string; strategy?: string }) => {
    const overrides: Record<string, string> = {};
    if (options.mode) overrides.TRADING_MODE = options.mode;
    if (options.strategy) overrides.STRATEGY = options.strategy;

    const config = loadConfig(overrides);
    const logger = createLogger(config.env.LOG_LEVEL, config.logDir, config.env.NODE_ENV !== "production");
    const connection = createConnection(config);
    const slot = await pingRpc(connection);
    logger.info({ slot, rpc: config.env.SOLANA_RPC_URL }, "RPC connected");

    const wallet = config.mode === "live" && config.env.PRIVATE_KEY ? loadKeypair(config.env.PRIVATE_KEY) : undefined;
    if (wallet) {
      logger.info({ pubkey: wallet.publicKey.toBase58() }, "live wallet loaded");
    }

    const bot = new TradingBot(config, logger, connection, wallet);
    const server = startHealthServer(config, logger, bot);

    const shutdown = async (signal: string) => {
      logger.info({ signal }, "shutting down");
      await bot.stop(signal);
      server.close();
      process.exit(0);
    };

    process.on("SIGINT", () => void shutdown("SIGINT"));
    process.on("SIGTERM", () => void shutdown("SIGTERM"));

    await bot.start();
  });

program
  .command("status")
  .description("Print persisted portfolio status")
  .option("-m, --mode <mode>", "paper or live", "paper")
  .action((options: { mode: string }) => {
    const mode = options.mode === "live" ? "live" : "paper";
    const config = loadConfig({ TRADING_MODE: "paper" });
    const store = new StateStore(config.stateDir, mode, config.env.STARTING_CAPITAL);
    const state = store.load();
    const open = state.positions.filter((position) => position.status === "open");
    console.log(
      JSON.stringify(
        {
          cash: state.cash,
          openPositions: open,
          fills: state.fills.slice(-10),
          bot: state.bot,
        },
        null,
        2,
      ),
    );
  });

program
  .command("backtest")
  .description("Run a historical or synthetic backtest")
  .option("-f, --file <path>", "CSV candles: timestamp,open,high,low,close,volume")
  .option("-s, --strategy <strategy>", "trend | mean-reversion | breakout", "trend")
  .action((options: { file?: string; strategy: string }) => {
    const config = loadConfig({ STRATEGY: options.strategy, TRADING_MODE: "paper" });
    const token = config.watchlist[0];
    if (!token) throw new Error("Watchlist is empty");
    const candles = options.file ? loadCandlesCsv(resolve(options.file)) : generateSyntheticCandles();
    const result = runBacktest({ config, token, candles });
    console.log(JSON.stringify(result, null, 2));
  });

program
  .command("wallet")
  .description("Show the public key for PRIVATE_KEY without printing the secret")
  .action(() => {
    const config = loadConfig({ TRADING_MODE: "paper" });
    if (!config.env.PRIVATE_KEY) {
      throw new Error("PRIVATE_KEY is not set");
    }
    console.log(publicKeyOf(config.env.PRIVATE_KEY));
  });

program.parseAsync(process.argv).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
