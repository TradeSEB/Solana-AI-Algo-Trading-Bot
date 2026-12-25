import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import pino, { type Logger as PinoLogger } from "pino";

export function createLogger(level: string, logDir: string, pretty: boolean): PinoLogger {
  mkdirSync(logDir, { recursive: true });
  const destination = resolve(logDir, "bot.log");

  return pino(
    {
      level,
      base: { service: "solana-ai-algo-trading-bot" },
      timestamp: pino.stdTimeFunctions.isoTime,
      redact: {
        paths: ["privateKey", "PRIVATE_KEY", "secretKey", "LLM_API_KEY", "apiKey"],
        censor: "[redacted]",
      },
    },
    pretty
      ? pino.transport({
          targets: [
            {
              target: "pino-pretty",
              options: { colorize: true, translateTime: "SYS:standard" },
              level,
            },
            {
              target: "pino/file",
              options: { destination },
              level,
            },
          ],
        })
      : pino.destination(destination),
  );
}

export type Logger = ReturnType<typeof createLogger>;
