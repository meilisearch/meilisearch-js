import { expect } from "vitest";
import type { IndexStats, StatsQuery } from "../../../src/index.js";

export function expectIndexSizeFields<Q extends StatsQuery | undefined>(
  stats: IndexStats<Q>,
  format: "raw" | "human",
) {
  const sizeType = format === "human" ? "string" : "number";
  const fields = [
    "indexSize",
    "usedIndexSize",
    "rawDocumentDbSize",
    "avgDocumentSize",
  ] as const;
  for (const field of fields) {
    expect(typeof stats[field], field).toBe(sizeType);
  }
}

export function expectInternalDatabaseSizes<Q extends StatsQuery | undefined>(
  stats: IndexStats<Q>,
  format: "raw" | "human",
) {
  const sizes = Object.entries(stats.internalDatabaseSizes ?? {});
  expect(sizes).not.toHaveLength(0);
  const sizeType = format === "human" ? "string" : "number";
  for (const [database, size] of sizes) {
    expect(typeof size, database).toBe(sizeType);
  }
}
