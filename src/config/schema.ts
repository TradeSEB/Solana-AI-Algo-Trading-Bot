import { z } from "zod";

const boolFromEnv = z
  .union([z.boolean(), z.string()])
  .transform((value) => {
    if (typeof value === "boolean") return value;
    return ["1", "true", "yes", "on"].includes(value.toLowerCase());
  });

const numberFromEnv = z.union([z.number(), z.string()]).transform((value, ctx) => {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Invalid number: ${value}` });
    return z.NEVER;
  }
  return parsed;
});

export const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),
  TRADING_MODE: z.enum(["paper", "live"]).default("paper"),
  SOLANA_RPC_URL: z.string().url().default("https://api.mainnet-beta.solana.com"),
  SOLANA_WS_URL: z.string().optional(),
  SOLANA_COMMITMENT: z.enum(["processed", "confirmed", "finalized"]).default("confirmed"),
  PRIVATE_KEY: z.string().optional(),
  QUOTE_MINT: z.string().default("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"),
  QUOTE_SYMBOL: z.string().default("USDC"),
  QUOTE_DECIMALS: numberFromEnv.default(6),
  JUPITER_QUOTE_URL: z.string().url().default("https://lite-api.jup.ag/swap/v1/quote"),
  JUPITER_SWAP_URL: z.string().url().default("https://lite-api.jup.ag/swap/v1/swap"),
  JUPITER_PRICE_URL: z.string().url().default("https://lite-api.jup.ag/price/v2"),
  SLIPPAGE_BPS: numberFromEnv.default(50),
  PRIORITY_FEE_LAMPORTS: numberFromEnv.default(100_000),
  STARTING_CAPITAL: numberFromEnv.default(1000),
  MAX_POSITION_PCT: numberFromEnv.default(0.15),
  MAX_OPEN_POSITIONS: numberFromEnv.default(4),
  RISK_PER_TRADE_PCT: numberFromEnv.default(0.01),
  DAILY_LOSS_LIMIT_PCT: numberFromEnv.default(0.05),
  MAX_DRAWDOWN_PCT: numberFromEnv.default(0.12),
  MIN_CONFIDENCE: numberFromEnv.default(0.62),
  COOLDOWN_AFTER_LOSS_MS: numberFromEnv.default(300_000),
  POLL_INTERVAL_MS: numberFromEnv.default(15_000),
  CANDLE_INTERVAL_MS: numberFromEnv.default(60_000),
  CANDLE_LOOKBACK: numberFromEnv.default(120),
  STRATEGY: z.enum(["trend", "mean-reversion", "breakout", "ai-hybrid"]).default("ai-hybrid"),
  MIN_LIQUIDITY_USD: numberFromEnv.default(50_000),
  MIN_VOLUME_24H_USD: numberFromEnv.default(25_000),
  REJECT_MINT_AUTHORITY: boolFromEnv.default(true),
  REJECT_FREEZE_AUTHORITY: boolFromEnv.default(true),
  LLM_ENABLED: boolFromEnv.default(false),
  LLM_BASE_URL: z.string().url().default("https://api.openai.com/v1"),
  LLM_API_KEY: z.string().optional(),
  LLM_MODEL: z.string().default("gpt-4o-mini"),
  LLM_TIMEOUT_MS: numberFromEnv.default(12_000),
  DEXSCREENER_URL: z.string().url().default("https://api.dexscreener.com/latest/dex/tokens"),
  BIRDEYE_API_KEY: z.string().optional(),
  BIRDEYE_URL: z.string().url().default("https://public-api.birdeye.so"),
  TELEGRAM_BOT_TOKEN: z.string().optional(),
  TELEGRAM_CHAT_ID: z.string().optional(),
  HEALTH_HOST: z.string().default("127.0.0.1"),
  HEALTH_PORT: numberFromEnv.default(8787),
  DATA_DIR: z.string().default("./data"),
  LIVE_CONFIRM: z.string().optional(),
});

export type EnvConfig = z.infer<typeof envSchema>;
