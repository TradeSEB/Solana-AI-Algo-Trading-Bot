import { describe, expect, it } from "vitest";
import { CandleBook } from "../src/market/candles.js";

describe("CandleBook", () => {
  it("aggregates ticks into interval candles", () => {
    const book = new CandleBook(60_000, 10);
    const t0 = 1_700_000_000_000;
    book.update("mint", 10, 5, t0);
    book.update("mint", 12, 3, t0 + 10_000);
    book.update("mint", 11, 2, t0 + 20_000);
    const first = book.get("mint")[0];
    expect(first?.open).toBe(10);
    expect(first?.high).toBe(12);
    expect(first?.low).toBe(10);
    expect(first?.close).toBe(11);
    expect(first?.volume).toBe(10);

    book.update("mint", 13, 1, t0 + 60_000);
    expect(book.get("mint")).toHaveLength(2);
  });
});
