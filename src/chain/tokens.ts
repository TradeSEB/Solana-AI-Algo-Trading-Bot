import { getMint } from "@solana/spl-token";
import { Connection, PublicKey } from "@solana/web3.js";
import type { TokenSafetyReport } from "../types.js";
import { withRetry } from "../utils/retry.js";

const WRAPPED_SOL = "So11111111111111111111111111111111111111112";

export async function inspectMint(
  connection: Connection,
  mint: string,
): Promise<{ mintAuthority: string | null; freezeAuthority: string | null; decimals: number }> {
  if (mint === WRAPPED_SOL) {
    return { mintAuthority: null, freezeAuthority: null, decimals: 9 };
  }

  const mintInfo = await withRetry(
    () => getMint(connection, new PublicKey(mint)),
    { retries: 2, minDelayMs: 300, maxDelayMs: 2_000 },
  );

  return {
    mintAuthority: mintInfo.mintAuthority ? mintInfo.mintAuthority.toBase58() : null,
    freezeAuthority: mintInfo.freezeAuthority ? mintInfo.freezeAuthority.toBase58() : null,
    decimals: mintInfo.decimals,
  };
}

export function evaluateTokenSafety(input: {
  mint: string;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  liquidityUsd: number;
  volume24hUsd: number;
  minLiquidityUsd: number;
  minVolumeUsd: number;
  rejectMintAuthority: boolean;
  rejectFreezeAuthority: boolean;
}): TokenSafetyReport {
  const reasons: string[] = [];

  if (input.rejectMintAuthority && input.mintAuthority) {
    reasons.push("mint authority is still enabled");
  }
  if (input.rejectFreezeAuthority && input.freezeAuthority) {
    reasons.push("freeze authority is still enabled");
  }
  if (input.liquidityUsd < input.minLiquidityUsd) {
    reasons.push(`liquidity ${input.liquidityUsd.toFixed(0)} USD is below minimum`);
  }
  if (input.volume24hUsd < input.minVolumeUsd) {
    reasons.push(`24h volume ${input.volume24hUsd.toFixed(0)} USD is below minimum`);
  }

  return {
    mint: input.mint,
    safe: reasons.length === 0,
    reasons,
    mintAuthority: input.mintAuthority,
    freezeAuthority: input.freezeAuthority,
    liquidityUsd: input.liquidityUsd,
    volume24hUsd: input.volume24hUsd,
  };
}
