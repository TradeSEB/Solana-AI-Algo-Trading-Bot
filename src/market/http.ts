import { withRetry, withTimeout } from "../utils/retry.js";

export async function fetchJson<T>(
  url: string,
  init: RequestInit = {},
  timeoutMs = 10_000,
): Promise<T> {
  return withRetry(
    async () => {
      const response = await withTimeout(
        fetch(url, {
          ...init,
          headers: {
            accept: "application/json",
            ...(init.headers ?? {}),
          },
        }),
        timeoutMs,
        url,
      );

      if (!response.ok) {
        const body = await response.text();
        throw new Error(`HTTP ${response.status} for ${url}: ${body.slice(0, 240)}`);
      }

      return (await response.json()) as T;
    },
    { retries: 2, minDelayMs: 350, maxDelayMs: 2_500 },
  );
}
