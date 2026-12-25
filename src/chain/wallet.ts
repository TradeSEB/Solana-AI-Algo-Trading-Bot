import { Keypair } from "@solana/web3.js";
import bs58 from "bs58";

export function loadKeypair(secret: string): Keypair {
  const trimmed = secret.trim();
  if (!trimmed) {
    throw new Error("PRIVATE_KEY is empty");
  }

  if (trimmed.startsWith("[")) {
    const bytes = Uint8Array.from(JSON.parse(trimmed) as number[]);
    return Keypair.fromSecretKey(bytes);
  }

  const decoded = bs58.decode(trimmed);
  if (decoded.length === 64) {
    return Keypair.fromSecretKey(decoded);
  }
  if (decoded.length === 32) {
    return Keypair.fromSeed(decoded);
  }

  throw new Error("PRIVATE_KEY must be a base58 secret key or a JSON byte array");
}

export function publicKeyOf(secret: string): string {
  return loadKeypair(secret).publicKey.toBase58();
}
