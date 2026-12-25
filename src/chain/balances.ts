import { getAccount, getAssociatedTokenAddress } from "@solana/spl-token";
import { Connection, LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import { fromBaseUnits } from "../utils/math.js";

export async function getSolBalance(connection: Connection, owner: PublicKey): Promise<number> {
  const lamports = await connection.getBalance(owner, "confirmed");
  return lamports / LAMPORTS_PER_SOL;
}

export async function getTokenBalance(
  connection: Connection,
  owner: PublicKey,
  mint: string,
  decimals: number,
): Promise<number> {
  try {
    const ata = await getAssociatedTokenAddress(new PublicKey(mint), owner);
    const account = await getAccount(connection, ata);
    return fromBaseUnits(account.amount, decimals);
  } catch {
    return 0;
  }
}
