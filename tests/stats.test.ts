import { afterAll, beforeEach, describe, expect, test } from "vitest";
import {
  clearAllIndexes,
  config,
  getClient,
} from "./utils/meilisearch-test-utils.js";
import {
  expectIndexSizeFields,
  expectInternalDatabaseSizes,
} from "./utils/assertions/index-stats.js";

const indexUid = "stats_test";
const permissions = [{ permission: "Master" }, { permission: "Admin" }];

beforeEach(async () => {
  await clearAllIndexes(config);
  const client = await getClient("Master");
  await client.createIndex(indexUid).waitTask();
});

afterAll(() => clearAllIndexes(config));

describe("Meilisearch", () => {
  describe.each(permissions)("getStats ($permission key)", ({ permission }) => {
    test("omits internal database sizes by default", async () => {
      const client = await getClient(permission);
      const { indexes } = await client.getStats();

      expectIndexSizeFields(indexes[indexUid], "raw");
      expect(indexes[indexUid]).not.toHaveProperty("internalDatabaseSizes");
    });

    test("returns numeric internal database sizes in raw format", async () => {
      const client = await getClient(permission);
      const { indexes } = await client.getStats({
        showInternalDatabaseSizes: true,
        sizeFormat: "raw",
      });

      expectIndexSizeFields(indexes[indexUid], "raw");
      expectInternalDatabaseSizes(indexes[indexUid], "raw");
    });
  });
});

describe("Index", () => {
  describe.each(permissions)("getStats ($permission key)", ({ permission }) => {
    test("omits internal database sizes by default", async () => {
      const client = await getClient(permission);
      const stats = await client.index(indexUid).getStats();

      expectIndexSizeFields(stats, "raw");
      expect(stats).not.toHaveProperty("internalDatabaseSizes");
    });

    test("returns numeric internal database sizes in raw format", async () => {
      const client = await getClient(permission);
      const stats = await client.index(indexUid).getStats({
        showInternalDatabaseSizes: true,
        sizeFormat: "raw",
      });

      expectIndexSizeFields(stats, "raw");
      expectInternalDatabaseSizes(stats, "raw");
    });
  });
});
