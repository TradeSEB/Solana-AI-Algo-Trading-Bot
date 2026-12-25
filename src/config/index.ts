import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import dotenv from "dotenv";
import type { AppConfigWatchlistFile, StrategyName, TradingMode } from "../types.js";
import { envSchema, type EnvConfig } from "./schema.js";

dotenv.config();

export interface RuntimeConfig {
  env: EnvConfig;
  mode: TradingMode;
  strategy: StrategyName;
  watchlist: AppConfigWatchlistFile["watchlist"];
  strategyParams: AppConfigWatchlistFile["strategies"];
  dataDir: string;
  stateDir: string;
  logDir: string;
  cacheDir: string;
}

function loadWatchlistFile(): AppConfigWatchlistFile {
  const path = resolve(process.cwd(), "config/default.json");
  const raw = readFileSync(path, "utf8");
  return JSON.parse(raw) as AppConfigWatchlistFile;
}

export function loadConfig(overrides: Partial<Record<string, string>> = {}): RuntimeConfig {
  const parsed = envSchema.safeParse({ ...process.env, ...overrides });
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid configuration: ${details}`);
  }

  const env = parsed.data;
  if (env.TRADING_MODE === "live") {
    if (!env.PRIVATE_KEY) {
      throw new Error("LIVE mode requires PRIVATE_KEY");
    }
    if (env.LIVE_CONFIRM !== "I_UNDERSTAND_LIVE_TRADING_RISK") {
      throw new Error(
        "LIVE mode requires LIVE_CONFIRM=I_UNDERSTAND_LIVE_TRADING_RISK to prevent accidental real trades",
      );
    }
  }

  const file = loadWatchlistFile();
  const dataDir = resolve(process.cwd(), env.DATA_DIR);

  return {
    env,
    mode: env.TRADING_MODE,
    strategy: env.STRATEGY,
    watchlist: file.watchlist,
    strategyParams: file.strategies,
    dataDir,
    stateDir: resolve(dataDir, "state"),
    logDir: resolve(dataDir, "logs"),
    cacheDir: resolve(dataDir, "cache"),
  };
}
