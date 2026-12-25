import { createServer, type Server } from "node:http";
import type { RuntimeConfig } from "../config/index.js";
import type { Logger } from "../utils/logger.js";

export interface HealthProvider {
  getStatus(): unknown;
}

export function startHealthServer(
  config: RuntimeConfig,
  logger: Logger,
  provider: HealthProvider,
): Server {
  const server = createServer((req, res) => {
    if (req.url === "/health") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: true, ts: Date.now() }));
      return;
    }
    if (req.url === "/status") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(provider.getStatus(), null, 2));
      return;
    }
    res.writeHead(404, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: "not found" }));
  });

  server.listen(config.env.HEALTH_PORT, config.env.HEALTH_HOST, () => {
    logger.info(
      { host: config.env.HEALTH_HOST, port: config.env.HEALTH_PORT },
      "health server listening",
    );
  });

  return server;
}
