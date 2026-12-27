import {
  afterAll,
  beforeEach,
  describe,
  expect,
  expectTypeOf,
  test,
} from "vitest";
import {
  ErrorStatusCode,
  type IndexStats,
  type Stats,
  type StatsQuery,
} from "../src/index.js";
import {
  BAD_HOST,
  Meilisearch,
  clearAllIndexes,
  config,
  getClient,
} from "./utils/meilisearch-test-utils.js";
import {
  expectIndexSizeFields,
  expectInternalDatabaseSizes,
} from "./utils/assertions/index-stats.js";

const indexUid = "stats_test";
const indexNoPk = {
  uid: "movies_test",
};
const indexPk = {
  uid: "movies_test2",
  primaryKey: "id",
};
const permissions = [{ permission: "Master" }, { permission: "Admin" }];

type UnionStatsQuery =
  | { sizeFormat: "human" }
  | { showInternalDatabaseSizes: true };

afterAll(() => clearAllIndexes(config));

describe("Meilisearch", () => {
  describe.each(permissions)("getStats ($permission key)", ({ permission }) => {
    beforeEach(async () => {
      await clearAllIndexes(config);
      const client = await getClient("Master");
      await client.createIndex(indexUid).waitTask();
    });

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

    test(`${permission} key: get /stats information`, async () => {
      const client = await getClient(permission);
      await client.createIndex(indexNoPk.uid).waitTask();

      const response: Stats = await client.getStats();
      const indexStats = response.indexes[indexNoPk.uid];

      expectTypeOf(response.databaseSize).toEqualTypeOf<number>();
      expectTypeOf(response.usedDatabaseSize).toEqualTypeOf<number>();
      expectTypeOf<
        Stats<{ showInternalDatabaseSizes: true }>["usedDatabaseSize"]
      >().toEqualTypeOf<number>();
      expectTypeOf<
        Stats<{ sizeFormat: "human" | "raw" }>["databaseSize"]
      >().toEqualTypeOf<string | number>();
      expectTypeOf<Stats<UnionStatsQuery>["databaseSize"]>().toEqualTypeOf<
        string | number
      >();
      expectTypeOf<IndexStats<UnionStatsQuery>["indexSize"]>().toEqualTypeOf<
        string | number
      >();
      expectTypeOf(indexStats.indexSize).toEqualTypeOf<number>();
      expectTypeOf(indexStats.usedIndexSize).toEqualTypeOf<number>();
      expectTypeOf(indexStats.rawDocumentDbSize).toEqualTypeOf<number>();
      expectTypeOf(indexStats.avgDocumentSize).toEqualTypeOf<number>();
      expect(response).toHaveProperty("databaseSize", expect.any(Number));
      expect(response).toHaveProperty("usedDatabaseSize", expect.any(Number));
      expect(response).toHaveProperty("lastUpdate");
      expect(response).toHaveProperty("indexes", expect.any(Object));
      expect(indexStats).toHaveProperty("indexSize", expect.any(Number));
      expect(indexStats).toHaveProperty("usedIndexSize", expect.any(Number));

      const raw = await client.getStats({ sizeFormat: "raw" });
      expectTypeOf(raw.databaseSize).toEqualTypeOf<number>();
      expectTypeOf(raw.usedDatabaseSize).toEqualTypeOf<number>();
      expect(raw).toHaveProperty("databaseSize", expect.any(Number));
      expect(raw).toHaveProperty("usedDatabaseSize", expect.any(Number));
    });

    test(`${permission} key: get /stats information with internal database sizes in human format`, async () => {
      const client = await getClient(permission);
      await client.createIndex(indexNoPk.uid).waitTask();

      const response = await client.getStats({
        showInternalDatabaseSizes: true,
        sizeFormat: "human",
      });
      const indexStats = response.indexes[indexNoPk.uid];
      // @ts-expect-error sizeFormat "human" returns size fields as strings
      const _numeric: Stats = response;

      expectTypeOf(response.databaseSize).toEqualTypeOf<string>();
      expectTypeOf(response.usedDatabaseSize).toEqualTypeOf<string>();
      expectTypeOf(response.lastUpdate).toEqualTypeOf<string>();
      expectTypeOf(indexStats.numberOfDocuments).toEqualTypeOf<number>();
      expectTypeOf(indexStats.indexSize).toEqualTypeOf<string>();
      expectTypeOf(indexStats.usedIndexSize).toEqualTypeOf<string>();
      expectTypeOf(indexStats.rawDocumentDbSize).toEqualTypeOf<string>();
      expectTypeOf(indexStats.avgDocumentSize).toEqualTypeOf<string>();
      expectTypeOf(indexStats.isIndexing).toEqualTypeOf<boolean>();
      expectTypeOf(indexStats.internalDatabaseSizes).toEqualTypeOf<
        Record<string, string> | undefined
      >();
      expect(response).toHaveProperty("databaseSize", expect.any(String));
      expect(response).toHaveProperty("usedDatabaseSize", expect.any(String));
      expectIndexSizeFields(indexStats, "human");
      expect(indexStats).toHaveProperty(
        "numberOfDocuments",
        expect.any(Number),
      );
      expectInternalDatabaseSizes(indexStats, "human");

      const query: StatsQuery = { sizeFormat: "human" };
      const fromQuery = await client.getStats(query);
      expectTypeOf(fromQuery.databaseSize).toEqualTypeOf<string | number>();
      expectTypeOf(fromQuery.usedDatabaseSize).toEqualTypeOf<string | number>();
      expectTypeOf(fromQuery.indexes[indexNoPk.uid].indexSize).toEqualTypeOf<
        string | number
      >();
      expect(typeof fromQuery.databaseSize).toBe("string");
    });
  });

  describe.each([{ permission: "Search" }])(
    "getStats ($permission key)",
    ({ permission }) => {
      beforeEach(() => {
        return clearAllIndexes(config);
      });

      test(`${permission} key: try to get /stats information and be denied`, async () => {
        const client = await getClient(permission);
        await expect(client.getStats()).rejects.toHaveProperty(
          "cause.code",
          ErrorStatusCode.INVALID_API_KEY,
        );
      });
    },
  );

  describe.each([{ permission: "No" }])(
    "getStats ($permission key)",
    ({ permission }) => {
      beforeEach(() => {
        return clearAllIndexes(config);
      });

      test(`${permission} key: try to get /stats information and be denied`, async () => {
        const client = await getClient(permission);
        await expect(client.getStats()).rejects.toHaveProperty(
          "cause.code",
          ErrorStatusCode.MISSING_AUTHORIZATION_HEADER,
        );
      });
    },
  );

  describe("getStats", () => {
    describe.each([
      { host: BAD_HOST, trailing: false },
      { host: `${BAD_HOST}/api`, trailing: false },
      { host: `${BAD_HOST}/trailing/`, trailing: true },
    ])("Tests on url construction", ({ host, trailing }) => {
      test(`stats route`, async () => {
        const route = `stats`;
        const client = new Meilisearch({ host });
        const strippedHost = trailing ? host.slice(0, -1) : host;
        await expect(client.getStats()).rejects.toHaveProperty(
          "message",
          `Request to ${strippedHost}/${route} has failed`,
        );
      });
    });
  });
});

describe("Index", () => {
  describe.each(permissions)("getStats ($permission key)", ({ permission }) => {
    beforeEach(async () => {
      await clearAllIndexes(config);
      const client = await getClient("Master");
      await client.createIndex(indexUid).waitTask();
    });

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

    test(`${permission} key: get stats of an index`, async () => {
      const client = await getClient(permission);
      await client.createIndex(indexNoPk.uid).waitTask();

      const response = await client.index(indexNoPk.uid).getStats();

      expectTypeOf(response).toEqualTypeOf<IndexStats>();
      expectTypeOf(response.indexSize).toEqualTypeOf<number>();
      expectTypeOf(response.usedIndexSize).toEqualTypeOf<number>();
      expectTypeOf(response.rawDocumentDbSize).toEqualTypeOf<number>();
      expectTypeOf(response.avgDocumentSize).toEqualTypeOf<number>();
      expect(response).toHaveProperty("numberOfDocuments", 0);
      expect(response).toHaveProperty("indexSize", expect.any(Number));
      expect(response).toHaveProperty("usedIndexSize", expect.any(Number));
      expect(response).toHaveProperty("isIndexing", false);
      expect(response).toHaveProperty("fieldDistribution", {});
      expect(response).toHaveProperty("numberOfEmbeddedDocuments", 0);
      expect(response).toHaveProperty("numberOfEmbeddings", 0);
      expect(response).toHaveProperty("rawDocumentDbSize", 0);
      expect(response).toHaveProperty("avgDocumentSize", 0);

      const raw = await client.index(indexNoPk.uid).getStats({
        sizeFormat: "raw",
      });
      expectTypeOf(raw.indexSize).toEqualTypeOf<number>();
      expectTypeOf(raw.usedIndexSize).toEqualTypeOf<number>();
      expectTypeOf(raw.rawDocumentDbSize).toEqualTypeOf<number>();
      expectTypeOf(raw.avgDocumentSize).toEqualTypeOf<number>();
      expect(raw).toHaveProperty("indexSize", expect.any(Number));
    });

    test(`${permission} key: get stats of an index with internal database sizes in human format`, async () => {
      const client = await getClient(permission);
      await client.createIndex(indexNoPk.uid).waitTask();

      const response = await client.index(indexNoPk.uid).getStats({
        showInternalDatabaseSizes: true,
        sizeFormat: "human",
      });
      // @ts-expect-error sizeFormat "human" returns size fields as strings
      const _numeric: IndexStats = response;

      expectTypeOf(response.numberOfDocuments).toEqualTypeOf<number>();
      expectTypeOf(response.indexSize).toEqualTypeOf<string>();
      expectTypeOf(response.usedIndexSize).toEqualTypeOf<string>();
      expectTypeOf(response.rawDocumentDbSize).toEqualTypeOf<string>();
      expectTypeOf(response.avgDocumentSize).toEqualTypeOf<string>();
      expectTypeOf(response.isIndexing).toEqualTypeOf<boolean>();
      expectTypeOf(response.internalDatabaseSizes).toEqualTypeOf<
        Record<string, string> | undefined
      >();
      expect(response).toHaveProperty("numberOfDocuments", 0);
      expectIndexSizeFields(response, "human");
      expect(response).toHaveProperty("isIndexing", false);
      expectInternalDatabaseSizes(response, "human");

      const query: StatsQuery = {
        showInternalDatabaseSizes: true,
        sizeFormat: "human",
      };
      const fromQuery = await client.index(indexNoPk.uid).getStats(query);
      expectTypeOf(fromQuery.indexSize).toEqualTypeOf<string | number>();
      expectTypeOf(fromQuery.internalDatabaseSizes).toEqualTypeOf<
        Record<string, string | number> | undefined
      >();
      expect(typeof fromQuery.indexSize).toBe("string");
    });
  });

  describe.each([{ permission: "Search" }])(
    "getStats ($permission key)",
    ({ permission }) => {
      beforeEach(() => {
        return clearAllIndexes(config);
      });

      test(`${permission} key: try to get stats and be denied`, async () => {
        const client = await getClient(permission);
        await expect(
          client.index(indexPk.uid).getStats(),
        ).rejects.toHaveProperty("cause.code", ErrorStatusCode.INVALID_API_KEY);
      });
    },
  );

  describe("getStats", () => {
    describe.each([
      { host: BAD_HOST, trailing: false },
      { host: `${BAD_HOST}/api`, trailing: false },
      { host: `${BAD_HOST}/trailing/`, trailing: true },
    ])("Tests on url construction", ({ host, trailing }) => {
      test(`getStats route`, async () => {
        const route = `indexes/${indexPk.uid}/stats`;
        const client = new Meilisearch({ host });
        const strippedHost = trailing ? host.slice(0, -1) : host;
        await expect(
          client.index(indexPk.uid).getStats(),
        ).rejects.toHaveProperty(
          "message",
          `Request to ${strippedHost}/${route} has failed`,
        );
      });
    });
  });
});
