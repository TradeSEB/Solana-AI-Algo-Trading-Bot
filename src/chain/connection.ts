import { Connection, type Commitment } from "@solana/web3.js";
import type { RuntimeConfig } from "../config/index.js";
import { withRetry } from "../utils/retry.js";

export function createConnection(config: RuntimeConfig): Connection {
  const commitment = config.env.SOLANA_COMMITMENT as Commitment;
  return new Connection(config.env.SOLANA_RPC_URL, {
    commitment,
    wsEndpoint: config.env.SOLANA_WS_URL,
    confirmTransactionInitialTimeout: 60_000,
  });
}

export async function pingRpc(connection: Connection): Promise<number> {
  return withRetry(
    async () => {
      const slot = await connection.getSlot("confirmed");
      if (!Number.isFinite(slot)) {
        throw new Error("RPC returned an invalid slot");
      }
      return slot;
    },
    { retries: 3, minDelayMs: 400, maxDelayMs: 4_000 },
  );
}
