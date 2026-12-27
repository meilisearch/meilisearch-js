import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vitest";
import {
  ErrorStatusCode,
  MeilisearchApiError,
  MeilisearchError,
  type ResourceResults,
} from "../src/index.js";
import {
  clearAllIndexes,
  config,
  BAD_HOST,
  Meilisearch,
  getClient,
  dataset,
  type Book,
  getKey,
  HOST,
  assert,
} from "./utils/meilisearch-test-utils.js";

const indexNoPk = {
  uid: "movies_test",
};
const indexPk = {
  uid: "movies_test2",
  primaryKey: "id",
};

afterAll(() => {
  return clearAllIndexes(config);
});

describe("Documents tests", () => {
  describe.each([{ permission: "Master" }, { permission: "Admin" }])(
    "Test on documents",
    ({ permission }) => {
      beforeEach(async () => {
        await clearAllIndexes(config);
        const client = await getClient("Master");
        await client.createIndex(indexNoPk.uid).waitTask();
        await client
          .createIndex(indexPk.uid, {
            primaryKey: indexPk.primaryKey,
          })
          .waitTask();
      });

      test(`${permission} key: Add documents to uid with primary key in batch`, async () => {
        const client = await getClient(permission);
        const tasks = client
          .index(indexPk.uid)
          .addDocumentsInBatches(dataset, 4);

        expect(tasks).toHaveLength(2);
        for (const task of tasks) {
          const { type, status } = await task.waitTask();
          assert.strictEqual(status, "succeeded");
          assert.strictEqual(type, "documentAdditionOrUpdate");
        }
      });

      test(`${permission} key: Get one document `, async () => {
        const client = await getClient(permission);
        await client.index(indexNoPk.uid).addDocuments(dataset).waitTask();

        const documentId = 1;
        const document = await client
          .index(indexNoPk.uid)
          .getDocument<Book>(documentId);

        expect(document.title).toEqual("Alice In Wonderland");
      });

      test(`${permission} key: Get one document with fields parameter`, async () => {
        const client = await getClient(permission);
        await client.index(indexNoPk.uid).addDocuments(dataset).waitTask();

        const documentId = 1;
        const document = await client
          .index(indexNoPk.uid)
          .getDocument<Book>(documentId, { fields: ["title"] });

        expect(document.title).toEqual("Alice In Wonderland");
        expect(document.id).toBeUndefined();
      });

      test(`${permission} key: Get one document with string fields parameter`, async () => {
        const client = await getClient(permission);
        await client.index(indexNoPk.uid).addDocuments(dataset).waitTask();

        const document = await client
          .index(indexNoPk.uid)
          .getDocument<Book>(1, { fields: "title" });

        expect(document.title).toEqual("Alice In Wonderland");
        expect(document.id).toBeUndefined();
      });

      test(`${permission} key: Get multiple documents by IDs`, async () => {
        const client = await getClient(permission);
        await client.index(indexPk.uid).addDocuments(dataset).waitTask();

        const documents = await client
          .index(indexPk.uid)
          .getDocuments<Book>({ ids: [1, 2] });

        expect(documents.results.length).toEqual(2);
        expect(documents.results.map(({ id }) => id).sort()).toEqual([1, 2]);
      });

      test(`${permission} key: Get documents with string fields`, async () => {
        const client = await getClient(permission);

        const documents = await client.index(indexNoPk.uid).getDocuments<Book>({
          fields: "id",
        });

        expect(
          documents.results.find((x) => Object.keys(x).length !== 1),
        ).toBeUndefined();
      });

      test(`${permission} key: Get documents with array fields`, async () => {
        const client = await getClient(permission);
        await client.index(indexPk.uid).addDocuments(dataset).waitTask();

        const documents = await client.index(indexPk.uid).getDocuments<Book>({
          fields: ["id"],
        });
        const onlyIdFields = Array.from(
          new Set(
            documents.results.reduce<string[]>(
              (acc, document) => [...acc, ...Object.keys(document)],
              [],
            ),
          ),
        );

        expect(onlyIdFields.length).toEqual(1);
        expect(onlyIdFields[0]).toEqual("id");
      });

      test(`${permission} key: Get documents with pagination`, async () => {
        const client = await getClient(permission);
        await client.index(indexPk.uid).addDocuments(dataset).waitTask();

        const documents = await client.index(indexPk.uid).getDocuments<Book>({
          limit: 1,
          offset: 2,
        });

        expect(documents.results.length).toEqual(1);
        expect(documents.limit).toEqual(1);
        expect(documents.offset).toEqual(2);
      });

      test(`${permission} key: Get documents with filters`, async () => {
        const client = await getClient(permission);

        await client
          .index(indexPk.uid)
          .updateFilterableAttributes(["id"])
          .waitTask();

        await client.index(indexPk.uid).addDocuments(dataset).waitTask();

        const documents = await client.index(indexPk.uid).getDocuments<Book>({
          filter: [["id = 1", "id = 2"]],
        });

        expect(documents.results.length).toEqual(2);
      });

      test(`${permission} key: Get documents should trigger error with a MeilisearchRequestError`, async () => {
        const apiKey = await getKey(permission);
        const client = new Meilisearch({ host: `${HOST}/indexes`, apiKey });

        await assert.rejects(
          client.index(indexPk.uid).getDocuments({ filter: "" }),
          Error,
          "404: Not Found",
        );
      });

      test(`${permission} key: Get documents should reject an invalid filter with a MeilisearchApiError`, async () => {
        const apiKey = await getKey(permission);
        const client = new Meilisearch({ host: `${HOST}`, apiKey });

        const error = await assert.rejects(
          client.index(indexPk.uid).getDocuments({ filter: "id = 1" }),
          MeilisearchApiError,
        );

        expect(error.cause?.code).toEqual(
          ErrorStatusCode.INVALID_DOCUMENT_FILTER,
        );
        expect(error.cause?.type).toEqual("invalid_request");
        expect(typeof error.cause?.message).toEqual("string");
        expect(typeof error.cause?.link).toEqual("string");
      });

      test(`${permission} key: Get documents from index that has NO primary key`, async () => {
        const client = await getClient(permission);
        await client.index(indexNoPk.uid).addDocuments(dataset).waitTask();

        const documents = await client.index(indexNoPk.uid).getDocuments<Book>({
          fields: "id",
        });

        expect(documents.results.length).toEqual(dataset.length);
      });

      test(`${permission} key: Get documents from index that has a primary key`, async () => {
        const client = await getClient(permission);
        await client.index(indexPk.uid).addDocuments(dataset).waitTask();

        const documents = await client.index(indexPk.uid).getDocuments<Book>();
        expect(documents.results.length).toEqual(dataset.length);
      });

      test(`${permission} key: Get documents with retrieveVectors to true`, async () => {
        const client = await getClient(permission);
        const adminKey = await getKey("Admin");

        await client.index(indexPk.uid).addDocuments(dataset).waitTask();

        // Get documents with POST
        const documentsPost = await client
          .index(indexPk.uid)
          .getDocuments<Book>({ retrieveVectors: true });

        expect(documentsPost.results.length).toEqual(dataset.length);
        expect(documentsPost.results[0]).toHaveProperty("_vectors");

        // Get documents with GET
        const res = await fetch(
          `${HOST}/indexes/${indexPk.uid}/documents?retrieveVectors=true`,
          {
            headers: {
              Authorization: `Bearer ${adminKey}`,
              "Content-Type": "application/json",
            },
            method: "GET",
          },
        );
        const documentsGet = (await res.json()) as ResourceResults<unknown[]>;

        expect(documentsGet.results.length).toEqual(dataset.length);
        expect(documentsGet.results[0]).toHaveProperty("_vectors");
      });

      test(`${permission} key: Get documents without retrieveVectors`, async () => {
        const client = await getClient(permission);
        const adminKey = await getKey("Admin");

        await client.index(indexPk.uid).addDocuments(dataset).waitTask();

        // Get documents with POST
        const documentsPost = await client
          .index(indexPk.uid)
          .getDocuments<Book>();

        expect(documentsPost.results.length).toEqual(dataset.length);
        expect(documentsPost.results[0]).not.toHaveProperty("_vectors");

        // Get documents with GET
        const res = await fetch(
          `${HOST}/indexes/${indexPk.uid}/documents?retrieveVectors=false`,
          {
            headers: {
              Authorization: `Bearer ${adminKey}`,
              "Content-Type": "application/json",
            },
            method: "GET",
          },
        );
        const documentsGet = (await res.json()) as ResourceResults<unknown[]>;

        expect(documentsGet.results.length).toEqual(dataset.length);
        expect(documentsGet.results[0]).not.toHaveProperty("_vectors");
      });

      test(`${permission} key: Get documents with sorting by single field`, async () => {
        const client = await getClient(permission);

        await client
          .index(indexPk.uid)
          .updateSortableAttributes(["id"])
          .waitTask();

        await client.index(indexPk.uid).addDocuments(dataset).waitTask();

        const documents = await client.index(indexPk.uid).getDocuments<Book>({
          sort: ["id:asc"],
        });

        expect(documents.results.length).toEqual(dataset.length);
        // Verify documents are sorted by id in ascending order
        const ids = documents.results.map((doc) => doc.id);
        const sortedIds = [...ids].sort((a, b) => a - b);
        expect(ids).toEqual(sortedIds);
      });

      test(`${permission} key: Get documents with sorting by multiple fields`, async () => {
        const client = await getClient(permission);

        await client
          .index(indexPk.uid)
          .updateSortableAttributes(["id", "title"])
          .waitTask();

        const customDocs: Book[] = [
          { id: 1, title: "Orders", genre: ["Drama"], author: "Author A" },
          { id: 2, title: "Orders", genre: ["Drama"], author: "Author B" },
          { id: 3, title: "Payments", genre: ["Drama"], author: "Author C" },
        ];

        await client.index(indexPk.uid).addDocuments(customDocs).waitTask();

        const documents = await client.index(indexPk.uid).getDocuments<Book>({
          sort: ["title:asc", "id:desc"],
        });

        expect(documents.results.length).toEqual(customDocs.length);
        const results = documents.results.map((doc) => ({
          title: doc.title,
          id: doc.id,
        }));
        expect(results).toEqual([
          { title: "Orders", id: 2 },
          { title: "Orders", id: 1 },
          { title: "Payments", id: 3 },
        ]);
      });

      test(`${permission} key: Get documents with empty sort array`, async () => {
        const client = await getClient(permission);

        await client
          .index(indexPk.uid)
          .updateSortableAttributes(["id"])
          .waitTask();

        await client.index(indexPk.uid).addDocuments(dataset).waitTask();

        const documents = await client.index(indexPk.uid).getDocuments<Book>({
          sort: [],
        });

        expect(documents.results.length).toEqual(dataset.length);
        // Should return documents in default order (no specific sorting)
      });

      test(`${permission} key: Get documents with sorting should trigger error for non-sortable attribute`, async () => {
        const client = await getClient(permission);

        await client.index(indexPk.uid).addDocuments(dataset).waitTask();

        const error = await assert.rejects(
          client.index(indexPk.uid).getDocuments({ sort: ["title:asc"] }),
          MeilisearchApiError,
        );

        expect(error.cause?.code).toEqual("invalid_document_sort");
        expect(error.cause?.type).toEqual("invalid_request");
        expect(typeof error.cause?.message).toEqual("string");
        expect(typeof error.cause?.link).toEqual("string");
      });

      test(`${permission} key: Replace documents from index that has NO primary key`, async () => {
        const client = await getClient(permission);
        await client.index(indexNoPk.uid).addDocuments(dataset).waitTask();
        const id = 2;
        const title = "The Red And The Black";

        await client
          .index(indexNoPk.uid)
          .addDocuments([{ id, title }])
          .waitTask();
        const response = await client.index(indexNoPk.uid).getDocument(id);

        expect(response).toHaveProperty("id", id);
        expect(response).toHaveProperty("title", title);
      });

      test(`${permission} key: Replace documents from index that has a primary key`, async () => {
        const client = await getClient(permission);
        const id = 2;
        const title = "The Red And The Black";

        await client
          .index(indexPk.uid)
          .addDocuments([{ id, title }])
          .waitTask();
        const response = await client.index(indexPk.uid).getDocument(id);

        expect(response).toHaveProperty("id", id);
        expect(response).toHaveProperty("title", title);
      });

      test(`${permission} key: Update document from index that has NO primary key`, async () => {
        const client = await getClient(permission);
        const id = 456;
        const title = "The Little Prince";

        await client
          .index(indexNoPk.uid)
          .updateDocuments([{ id, title }])
          .waitTask();
        const response = await client.index(indexNoPk.uid).getDocument(id);

        expect(response).toHaveProperty("id", id);
        expect(response).toHaveProperty("title", title);
      });

      test(`${permission} key: Update document from index that has a primary key`, async () => {
        const client = await getClient(permission);
        const id = 456;
        const title = "The Little Prince";
        await client
          .index(indexPk.uid)
          .updateDocuments([{ id, title }])
          .waitTask();
        const response = await client.index(indexPk.uid).getDocument(id);

        expect(response).toHaveProperty("id", id);
        expect(response).toHaveProperty("title", title);
      });

      test(`${permission} key: Partial update of a document`, async () => {
        const client = await getClient(permission);
        const id = 456;
        await client
          .index<Book>(indexPk.uid)
          .updateDocuments([{ id }])
          .waitTask();

        const response = await client.index(indexPk.uid).getDocument(id);

        expect(response).toHaveProperty("id", id);
        expect(response).not.toHaveProperty("title");
      });

      test(`${permission} key: Update document from index that has a primary key in batch`, async () => {
        const client = await getClient(permission);
        const tasks = client
          .index(indexPk.uid)
          .updateDocumentsInBatches(dataset, 2);

        for (const EnqueuedTask of tasks) {
          const task = await EnqueuedTask.waitTask();
          assert.strictEqual(task.status, "succeeded");
          assert.strictEqual(task.type, "documentAdditionOrUpdate");
        }
        expect(tasks).toHaveLength(4);
      });

      test(`${permission} key: Partial update of a document in batch`, async () => {
        const client = await getClient(permission);
        const partialDocument = { id: 1 };

        const tasks = client
          .index<Book>(indexPk.uid)
          .updateDocumentsInBatches([partialDocument], 2);

        for (const EnqueuedTask of tasks) {
          const task = await EnqueuedTask.waitTask();

          assert.strictEqual(task.status, "succeeded");
          assert.strictEqual(task.type, "documentAdditionOrUpdate");
        }
        expect(tasks).toHaveLength(1);
      });

      test(`${permission} key: Add document with update documents function from index that has NO primary key`, async () => {
        const client = await getClient(permission);
        await client.index(indexNoPk.uid).addDocuments(dataset).waitTask();
        const id = 9;
        const title = "1984";

        await client
          .index(indexNoPk.uid)
          .updateDocuments([{ id, title }])
          .waitTask();
        const document = await client.index(indexNoPk.uid).getDocument(id);
        const documents = await client
          .index(indexNoPk.uid)
          .getDocuments<Book>();

        expect(document).toHaveProperty("id", id);
        expect(document).toHaveProperty("title", title);
        expect(documents.results.length).toEqual(dataset.length + 1);
      });

      test(`${permission} key: Add document with update documents function from index that has a primary key`, async () => {
        const client = await getClient(permission);
        await client.index(indexPk.uid).addDocuments(dataset).waitTask();
        const id = 9;
        const title = "1984";
        await client
          .index(indexPk.uid)
          .updateDocuments([{ id, title }])
          .waitTask();

        const document = await client.index(indexPk.uid).getDocument(id);
        const documents = await client.index(indexPk.uid).getDocuments<Book>();

        expect(document).toHaveProperty("id", id);
        expect(document).toHaveProperty("title", title);
        expect(documents.results.length).toEqual(dataset.length + 1);
      });

      test(`${permission} key: Add document and infer correct "_id" primary key`, async () => {
        const client = await getClient(permission);

        const doc = {
          title: "hello",
          _id: 1,
        };
        await client.index(indexNoPk.uid).addDocuments([doc]).waitTask();

        const index = await client.index(indexNoPk.uid).fetchInfo();

        expect(index).toHaveProperty("primaryKey", "_id");
      });

      test(`${permission} key: Add document and infer correct "findmeid" primary key`, async () => {
        const client = await getClient(permission);
        const doc = {
          title: "hello",
          findmeid: 1,
        };
        await client.index(indexNoPk.uid).addDocuments([doc]).waitTask();

        const index = await client.index(indexNoPk.uid).fetchInfo();

        expect(index).toHaveProperty("primaryKey", "findmeid");
      });

      test(`${permission} key: Add document with two inferable primary key`, async () => {
        const client = await getClient(permission);
        const doc = {
          title: "hello",
          id: 1,
          _id: 1,
        };
        const task = await client
          .index(indexNoPk.uid)
          .addDocuments([doc])
          .waitTask();
        const index = await client.index(indexNoPk.uid).fetchInfo();

        expect(task.error?.code).toEqual(
          "index_primary_key_multiple_candidates_found",
        );
        expect(index).toHaveProperty("primaryKey", null);
      });

      test(`${permission} key: Add document with none inferable primary key`, async () => {
        const client = await getClient(permission);
        const doc = {
          title: "hello",
          idfindme: 1,
        };
        const task = await client
          .index(indexNoPk.uid)
          .addDocuments([doc])
          .waitTask();
        const index = await client.index(indexNoPk.uid).fetchInfo();

        expect(task.error?.code).toEqual(
          "index_primary_key_no_candidate_found",
        );
        expect(index).toHaveProperty("primaryKey", null);
      });

      test(`${permission} key: Delete a document from index that has NO primary key`, async () => {
        const client = await getClient(permission);
        await client.index(indexNoPk.uid).addDocuments(dataset).waitTask();
        const id = 9;

        await client.index(indexNoPk.uid).deleteDocument(id).waitTask();
        const documents = await client
          .index(indexNoPk.uid)
          .getDocuments<Book>();

        expect(documents.results.length).toEqual(dataset.length);
      });

      test(`${permission} key: Delete a document from index that has a primary key`, async () => {
        const client = await getClient(permission);
        await client.index(indexPk.uid).addDocuments(dataset).waitTask();

        const id = 9;
        await client.index(indexPk.uid).deleteDocument(id).waitTask();
        const response = await client.index(indexPk.uid).getDocuments<Book>();

        expect(response.results.length).toEqual(dataset.length);
      });

      test(`${permission} key: Delete some documents with string filters`, async () => {
        const client = await getClient(permission);
        await client.index(indexPk.uid).updateFilterableAttributes(["id"]);
        await client.index(indexPk.uid).addDocuments(dataset).waitTask();

        const resolvedTask = await client
          .index(indexPk.uid)
          .deleteDocuments({ filter: "id IN [1, 2]" })
          .waitTask();

        const documents = await client.index(indexPk.uid).getDocuments<Book>();

        expect(resolvedTask.details?.deletedDocuments).toEqual(2);
        expect(documents.results.length).toEqual(dataset.length - 2);
      });

      test(`${permission} key: Delete some documents with array filters`, async () => {
        const client = await getClient(permission);
        await client.index(indexPk.uid).updateFilterableAttributes(["id"]);
        await client.index(indexPk.uid).addDocuments(dataset).waitTask();

        const resolvedTask = await client
          .index(indexPk.uid)
          .deleteDocuments({ filter: [["id = 1", "id = 2"]] })
          .waitTask();

        const documents = await client.index(indexPk.uid).getDocuments<Book>();

        expect(resolvedTask.details?.deletedDocuments).toEqual(2);
        expect(documents.results.length).toEqual(dataset.length - 2);
      });

      test(`${permission} key: Delete some documents from index that has NO primary key`, async () => {
        const client = await getClient(permission);
        await client.index(indexNoPk.uid).addDocuments(dataset).waitTask();

        const ids = [1, 2];
        const resolvedTask = await client
          .index(indexNoPk.uid)
          .deleteDocuments(ids)
          .waitTask();

        const documents = await client
          .index(indexNoPk.uid)
          .getDocuments<Book>();
        const returnedIds = documents.results.map((x) => x.id);

        expect(resolvedTask.details?.deletedDocuments).toEqual(2);
        expect(resolvedTask.details?.providedIds).toEqual(2);
        expect(documents.results.length).toEqual(dataset.length - 2);
        expect(returnedIds).not.toContain(ids[0]);
        expect(returnedIds).not.toContain(ids[1]);
      });

      test(`${permission} key: Delete some documents from index that has a primary key`, async () => {
        const client = await getClient(permission);
        await client.index(indexPk.uid).addDocuments(dataset).waitTask();

        const ids = [1, 2];
        await client.index(indexPk.uid).deleteDocuments(ids).waitTask();
        const documents = await client.index(indexPk.uid).getDocuments<Book>();
        const returnedIds = documents.results.map((x) => x.id);

        expect(documents.results.length).toEqual(dataset.length - 2);
        expect(returnedIds).not.toContain(ids[0]);
        expect(returnedIds).not.toContain(ids[1]);
      });

      test(`${permission} key: Delete some documents should reject an invalid filter with a MeilisearchApiError`, async () => {
        const client = await getClient(permission);
        await client.createIndex(indexPk.uid).waitTask();

        const error = await assert.rejects(
          client.index(indexPk.uid).deleteDocuments({ filter: "" }),
          MeilisearchApiError,
        );

        expect(error.cause?.code).toEqual(
          ErrorStatusCode.INVALID_DOCUMENT_FILTER,
        );
        expect(error.cause?.type).toEqual("invalid_request");
        expect(typeof error.cause?.message).toEqual("string");
        expect(typeof error.cause?.link).toEqual("string");
      });

      test(`${permission} key: Delete some documents should trigger error with a hint on a MeilisearchRequestError`, async () => {
        const apiKey = await getKey(permission);
        const client = new Meilisearch({ host: `${HOST}/indexes`, apiKey });

        await assert.rejects(
          client.index(indexPk.uid).deleteDocuments({ filter: "id = 1" }),
          Error,
          "404: Not Found",
        );
      });

      test(`${permission} key: Delete all document from index that has NO primary key`, async () => {
        const client = await getClient(permission);
        await client.index(indexNoPk.uid).deleteAllDocuments().waitTask();

        const documents = await client
          .index(indexNoPk.uid)
          .getDocuments<Book>();
        expect(documents.results.length).toEqual(0);
      });

      test(`${permission} key: Delete all document from index that has a primary key`, async () => {
        const client = await getClient(permission);
        await client.index(indexPk.uid).deleteAllDocuments().waitTask();

        const documents = await client.index(indexPk.uid).getDocuments<Book>();
        expect(documents.results.length).toEqual(0);
      });

      test(`${permission} key: Add documents with customMetadata and verify it is attached to the task`, async () => {
        const client = await getClient(permission);
        const task = await client
          .index(indexPk.uid)
          .addDocuments(dataset, { customMetadata: "test-metadata" })
          .waitTask();

        expect(task.customMetadata).toEqual("test-metadata");
      });

      test(`${permission} key: Delete all documents with customMetadata and verify it is attached to the task`, async () => {
        const client = await getClient(permission);
        await client.index(indexPk.uid).addDocuments(dataset).waitTask();
        const task = await client
          .index(indexPk.uid)
          .deleteAllDocuments({ customMetadata: "delete-all-metadata" })
          .waitTask();

        expect(task.customMetadata).toEqual("delete-all-metadata");
      });

      test(`${permission} key: Try to get deleted document from index that has NO primary key`, async () => {
        const client = await getClient(permission);
        await expect(
          client.index(indexNoPk.uid).getDocument(1),
        ).rejects.toHaveProperty(
          "cause.code",
          ErrorStatusCode.DOCUMENT_NOT_FOUND,
        );
      });

      test(`${permission} key: Try to get deleted document from index that has a primary key`, async () => {
        const client = await getClient(permission);
        await expect(
          client.index(indexPk.uid).getDocument(1),
        ).rejects.toHaveProperty(
          "cause.code",
          ErrorStatusCode.DOCUMENT_NOT_FOUND,
        );
      });

      test(`${permission} key: Add documents from index with no primary key by giving a primary key as parameter`, async () => {
        const client = await getClient(permission);
        const docs = [
          {
            id: 1,
            unique: 2,
            title: "Le Rouge et le Noir",
          },
        ];
        const pkIndex = "update_pk";
        await client.createIndex(pkIndex).waitTask();

        await client
          .index(pkIndex)
          .addDocuments(docs, { primaryKey: "unique" })
          .waitTask();

        const response = await client.index(pkIndex).getRawInfo();
        expect(response).toHaveProperty("uid", pkIndex);
        expect(response).toHaveProperty("primaryKey", "unique");
      });

      test(`${permission} key: Add documents with skipCreation:true does not create new documents`, async () => {
        const client = await getClient(permission);

        // Pre-populate the index with one document
        await client
          .index(indexPk.uid)
          .addDocuments([{ id: 1, title: "Existing doc" }])
          .waitTask();

        // Try to add a mix of existing and new documents with skipCreation:true
        await client
          .index(indexPk.uid)
          .addDocuments(
            [
              { id: 1, title: "Updated existing doc" }, // exists → should be updated
              { id: 999, title: "New doc" }, // new → should be skipped
            ],
            { skipCreation: true },
          )
          .waitTask();

        const existingDoc = await client.index(indexPk.uid).getDocument(1);
        expect(existingDoc).toHaveProperty("title", "Updated existing doc");

        await expect(
          client.index(indexPk.uid).getDocument(999),
        ).rejects.toHaveProperty(
          "cause.code",
          ErrorStatusCode.DOCUMENT_NOT_FOUND,
        );
      });

      test(`${permission} key: Update documents with skipCreation:true does not create new documents`, async () => {
        const client = await getClient(permission);

        // Pre-populate the index with one document
        await client
          .index(indexPk.uid)
          .addDocuments([{ id: 1, title: "Existing doc" }])
          .waitTask();

        // Try to update a mix of existing and new documents with skipCreation:true
        await client
          .index(indexPk.uid)
          .updateDocuments(
            [
              { id: 1, title: "Updated existing doc" }, // exists → should be updated
              { id: 999, title: "New doc" }, // new → should be skipped
            ],
            { skipCreation: true },
          )
          .waitTask();

        const existingDoc = await client.index(indexPk.uid).getDocument(1);
        expect(existingDoc).toHaveProperty("title", "Updated existing doc");

        await expect(
          client.index(indexPk.uid).getDocument(999),
        ).rejects.toHaveProperty(
          "cause.code",
          ErrorStatusCode.DOCUMENT_NOT_FOUND,
        );
      });

      test(`${permission} key: Add a document without a primary key and check response in task status`, async () => {
        const client = await getClient(permission);
        const docs = [
          {
            title: "Le Rouge et le Noir",
          },
        ];

        const { error } = await client
          .index(indexNoPk.uid)
          .addDocuments(docs)
          .waitTask();

        expect(error).toHaveProperty("code");
        expect(error).toHaveProperty("link");
        expect(error).toHaveProperty("message");
        expect(error).toHaveProperty("type");
      });

      test(`${permission} key: Try to add documents from index with no primary key with NO valid primary key, task should fail`, async () => {
        const client = await getClient(permission);
        const task = await client
          .index(indexNoPk.uid)
          .addDocuments([
            {
              unique: 2,
              title: "Le Rouge et le Noir",
            },
          ])
          .waitTask();

        const index = await client.index(indexNoPk.uid).getRawInfo();

        expect(index.uid).toEqual(indexNoPk.uid);
        expect(index.primaryKey).toEqual(null);
        expect(task.status).toEqual("failed");
      });

      test(`${permission} key: test updateDocumentsByFunction`, async () => {
        const client = await getClient(permission);
        const index = client.index<(typeof dataset)[number]>(indexPk.uid);

        await index.updateFilterableAttributes(["id"]).waitTask();

        await (
          await getClient("Master")
        ).updateExperimentalFeatures({
          editDocumentsByFunction: true,
        });

        await index.addDocuments(dataset).waitTask();

        await index
          .updateDocumentsByFunction({
            context: { ctx: "Harry" },
            filter: "id = 4",
            function: "doc.comment = `Yer a wizard, ${context.ctx}!`",
          })
          .waitTask();

        const doc = await index.getDocument(4);

        expect(doc).toHaveProperty("comment", "Yer a wizard, Harry!");
      });
    },
  );

  describe.each([{ permission: "Search" }])(
    "Test on documents",
    ({ permission }) => {
      beforeEach(() => {
        return clearAllIndexes(config);
      });

      test(`${permission} key: Try to add documents and be denied`, async () => {
        const client = await getClient(permission);
        await expect(
          client.index(indexPk.uid).addDocuments([]),
        ).rejects.toHaveProperty("cause.code", ErrorStatusCode.INVALID_API_KEY);
      });

      test(`${permission} key: Try to update documents and be denied`, async () => {
        const client = await getClient(permission);
        await expect(
          client.index(indexPk.uid).updateDocuments([]),
        ).rejects.toHaveProperty("cause.code", ErrorStatusCode.INVALID_API_KEY);
      });

      test(`${permission} key: Try to get documents and be denied`, async () => {
        const client = await getClient(permission);
        await expect(
          client.index(indexPk.uid).getDocuments<Book>(),
        ).rejects.toHaveProperty("cause.code", ErrorStatusCode.INVALID_API_KEY);
      });

      test(`${permission} key: Try to delete one document and be denied`, async () => {
        const client = await getClient(permission);
        await expect(
          client.index(indexPk.uid).deleteDocument(1),
        ).rejects.toHaveProperty("cause.code", ErrorStatusCode.INVALID_API_KEY);
      });

      test(`${permission} key: Try to delete some documents and be denied`, async () => {
        const client = await getClient(permission);
        await expect(
          client.index(indexPk.uid).deleteDocuments([1, 2]),
        ).rejects.toHaveProperty("cause.code", ErrorStatusCode.INVALID_API_KEY);
      });

      test(`${permission} key: Try to delete all documents and be denied`, async () => {
        const client = await getClient(permission);
        await expect(
          client.index(indexPk.uid).deleteAllDocuments(),
        ).rejects.toHaveProperty("cause.code", ErrorStatusCode.INVALID_API_KEY);
      });

      test(`${permission} key: Try updateDocumentsByFunction and be denied`, async () => {
        const client = await getClient(permission);

        await (
          await getClient("Master")
        ).updateExperimentalFeatures({
          editDocumentsByFunction: true,
        });

        await expect(
          client.index(indexPk.uid).updateDocumentsByFunction({ function: "" }),
        ).rejects.toHaveProperty("cause.code", ErrorStatusCode.INVALID_API_KEY);
      });
    },
  );

  describe.each([{ permission: "No" }])(
    "Test on documents",
    ({ permission }) => {
      beforeEach(() => {
        return clearAllIndexes(config);
      });

      test(`${permission} key: Try to add documents and be denied`, async () => {
        const client = await getClient(permission);
        await expect(
          client.index(indexPk.uid).addDocuments([]),
        ).rejects.toHaveProperty(
          "cause.code",
          ErrorStatusCode.MISSING_AUTHORIZATION_HEADER,
        );
      });

      test(`${permission} key: Try to update documents and be denied`, async () => {
        const client = await getClient(permission);
        await expect(
          client.index(indexPk.uid).updateDocuments([]),
        ).rejects.toHaveProperty(
          "cause.code",
          ErrorStatusCode.MISSING_AUTHORIZATION_HEADER,
        );
      });

      test(`${permission} key: Try to get documents and be denied`, async () => {
        const client = await getClient(permission);
        await expect(
          client.index(indexPk.uid).getDocuments<Book>(),
        ).rejects.toHaveProperty(
          "cause.code",
          ErrorStatusCode.MISSING_AUTHORIZATION_HEADER,
        );
      });

      test(`${permission} key: Try to delete one document and be denied`, async () => {
        const client = await getClient(permission);
        await expect(
          client.index(indexPk.uid).deleteDocument(1),
        ).rejects.toHaveProperty(
          "cause.code",
          ErrorStatusCode.MISSING_AUTHORIZATION_HEADER,
        );
      });

      test(`${permission} key: Try to delete some documents and be denied`, async () => {
        const client = await getClient(permission);
        await expect(
          client.index(indexPk.uid).deleteDocuments([1, 2]),
        ).rejects.toHaveProperty(
          "cause.code",
          ErrorStatusCode.MISSING_AUTHORIZATION_HEADER,
        );
      });

      test(`${permission} key: Try to delete all documents and be denied`, async () => {
        const client = await getClient(permission);
        await expect(
          client.index(indexPk.uid).deleteAllDocuments(),
        ).rejects.toHaveProperty(
          "cause.code",
          ErrorStatusCode.MISSING_AUTHORIZATION_HEADER,
        );
      });

      test(`${permission} key: Try updateDocumentsByFunction and be denied`, async () => {
        const client = await getClient(permission);

        await (
          await getClient("Master")
        ).updateExperimentalFeatures({
          editDocumentsByFunction: true,
        });

        await expect(
          client.index(indexPk.uid).updateDocumentsByFunction({ function: "" }),
        ).rejects.toHaveProperty(
          "cause.code",
          ErrorStatusCode.MISSING_AUTHORIZATION_HEADER,
        );
      });
    },
  );

  describe.each([
    { host: BAD_HOST, trailing: false },
    { host: `${BAD_HOST}/api`, trailing: false },
    { host: `${BAD_HOST}/trailing/`, trailing: true },
  ])("Tests on url construction", ({ host, trailing }) => {
    test(`getDocument route`, async () => {
      const route = `indexes/${indexPk.uid}/documents/1`;
      const client = new Meilisearch({ host });
      const strippedHost = trailing ? host.slice(0, -1) : host;
      await expect(
        client.index(indexPk.uid).getDocument(1),
      ).rejects.toHaveProperty(
        "message",
        `Request to ${strippedHost}/${route} has failed`,
      );
    });

    test(`getDocuments route`, async () => {
      const route = `indexes/${indexPk.uid}/documents`;
      const client = new Meilisearch({ host });
      const strippedHost = trailing ? host.slice(0, -1) : host;
      await expect(
        client.index(indexPk.uid).getDocuments<Book>(),
      ).rejects.toHaveProperty(
        "message",
        `Request to ${strippedHost}/${route} has failed`,
      );
    });

    test(`addDocuments route`, async () => {
      const route = `indexes/${indexPk.uid}/documents`;
      const client = new Meilisearch({ host });
      const strippedHost = trailing ? host.slice(0, -1) : host;
      await expect(
        client.index(indexPk.uid).addDocuments([]),
      ).rejects.toHaveProperty(
        "message",
        `Request to ${strippedHost}/${route} has failed`,
      );
    });

    test(`updateDocuments route`, async () => {
      const route = `indexes/${indexPk.uid}/documents`;
      const client = new Meilisearch({ host });
      const strippedHost = trailing ? host.slice(0, -1) : host;
      await expect(
        client.index(indexPk.uid).updateDocuments([]),
      ).rejects.toHaveProperty(
        "message",
        `Request to ${strippedHost}/${route} has failed`,
      );
    });

    test(`deleteDocument route`, async () => {
      const route = `indexes/${indexPk.uid}/documents/1`;
      const client = new Meilisearch({ host });
      const strippedHost = trailing ? host.slice(0, -1) : host;
      await expect(
        client.index(indexPk.uid).deleteDocument("1"),
      ).rejects.toHaveProperty(
        "message",
        `Request to ${strippedHost}/${route} has failed`,
      );
    });

    test(`deleteDocuments route`, async () => {
      const route = `indexes/${indexPk.uid}/documents/delete-batch`;
      const client = new Meilisearch({ host });
      const strippedHost = trailing ? host.slice(0, -1) : host;
      await expect(
        client.index(indexPk.uid).deleteDocuments([]),
      ).rejects.toHaveProperty(
        "message",
        `Request to ${strippedHost}/${route} has failed`,
      );
    });

    test(`deleteAllDocuments route`, async () => {
      const route = `indexes/${indexPk.uid}/documents`;
      const client = new Meilisearch({ host });
      const strippedHost = trailing ? host.slice(0, -1) : host;
      await expect(
        client.index(indexPk.uid).deleteAllDocuments(),
      ).rejects.toHaveProperty(
        "message",
        `Request to ${strippedHost}/${route} has failed`,
      );
    });

    test(`updateDocumentsByFunction route`, async () => {
      const route = `indexes/${indexPk.uid}/documents/edit`;
      const client = new Meilisearch({ host });
      const strippedHost = trailing ? host.slice(0, -1) : host;

      await (
        await getClient("Master")
      ).updateExperimentalFeatures({
        editDocumentsByFunction: true,
      });

      await expect(
        client.index(indexPk.uid).updateDocumentsByFunction({ function: "" }),
      ).rejects.toHaveProperty(
        "message",
        `Request to ${strippedHost}/${route} has failed`,
      );
    });
  });

  describe("batchSize validation", () => {
    beforeEach(() => {
      vi.spyOn(globalThis, "fetch").mockImplementation(() =>
        Promise.resolve(
          new Response(JSON.stringify({ taskUid: 1 }), {
            status: 202,
            headers: { "Content-Type": "application/json" },
          }),
        ),
      );
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    describe("addDocumentsInBatches", () => {
      test("throws on batchSize 0 without firing requests", () => {
        const client = new Meilisearch({ host: "http://localhost:7700" });
        expect(() =>
          client
            .index("movies")
            .addDocumentsInBatches([{ id: 1 }, { id: 2 }], 0),
        ).toThrow(MeilisearchError);
        expect(globalThis.fetch).not.toHaveBeenCalled();
      });

      test("throws on NaN batchSize without firing requests", () => {
        const client = new Meilisearch({ host: "http://localhost:7700" });
        expect(() =>
          client.index("movies").addDocumentsInBatches([{ id: 1 }], Number.NaN),
        ).toThrow(MeilisearchError);
        expect(globalThis.fetch).not.toHaveBeenCalled();
      });

      test("throws on fractional batchSize without firing requests", () => {
        const client = new Meilisearch({ host: "http://localhost:7700" });
        expect(() =>
          client.index("movies").addDocumentsInBatches([{ id: 1 }], 2.5),
        ).toThrow(MeilisearchError);
        expect(globalThis.fetch).not.toHaveBeenCalled();
      });

      test("splits valid batches", async () => {
        const client = new Meilisearch({ host: "http://localhost:7700" });
        const batches = client
          .index("movies")
          .addDocumentsInBatches(
            [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 5 }],
            2,
          );
        expect(batches).toHaveLength(3);
        await Promise.all(batches);
        expect(vi.mocked(globalThis.fetch)).toHaveBeenCalledTimes(3);
      });
    });

    describe("updateDocumentsInBatches", () => {
      test("throws on negative batchSize without firing requests", () => {
        const client = new Meilisearch({ host: "http://localhost:7700" });
        expect(() =>
          client.index("movies").updateDocumentsInBatches([{ id: 1 }], -5),
        ).toThrow(MeilisearchError);
        expect(globalThis.fetch).not.toHaveBeenCalled();
      });

      test("throws on fractional batchSize without firing requests", () => {
        const client = new Meilisearch({ host: "http://localhost:7700" });
        expect(() =>
          client.index("movies").updateDocumentsInBatches([{ id: 1 }], 1.5),
        ).toThrow(MeilisearchError);
        expect(globalThis.fetch).not.toHaveBeenCalled();
      });

      test("splits valid batches", async () => {
        const client = new Meilisearch({ host: "http://localhost:7700" });
        const batches = client
          .index("movies")
          .updateDocumentsInBatches([{ id: 1 }, { id: 2 }, { id: 3 }], 2);
        expect(batches).toHaveLength(2);
        await Promise.all(batches);
        expect(vi.mocked(globalThis.fetch)).toHaveBeenCalledTimes(2);
      });
    });
  });
});

describe("index", () => {
  const requestedURLs: string[] = [];
  const client = new Meilisearch({
    host: "http://localhost:7700",
    httpClient: (input) => {
      requestedURLs.push((input as URL).href);
      return Promise.resolve({});
    },
  });

  beforeEach(() => {
    requestedURLs.length = 0;
  });

  describe("getDocument", () => {
    test("encodes the document id as a single path segment", async () => {
      await client.index("movies").getDocument("../../../keys?limit=1");

      expect(requestedURLs).toEqual([
        "http://localhost:7700/indexes/movies/documents/..%2F..%2F..%2Fkeys%3Flimit%3D1",
      ]);
    });

    test("encodes the index uid as a single path segment", async () => {
      await client.index("../../keys").getDocument(1);

      expect(requestedURLs).toEqual([
        "http://localhost:7700/indexes/..%2F..%2Fkeys/documents/1",
      ]);
    });

    test.for(["", ".", ".."])(
      "rejects the document id %j without sending a request",
      async (documentId) => {
        await expect(
          client.index("movies").getDocument(documentId),
        ).rejects.toThrow(MeilisearchError);
        expect(requestedURLs).toEqual([]);
      },
    );

    test.for(["", ".", ".."])(
      "rejects the index uid %j without sending a request",
      async (uid) => {
        await expect(client.index(uid).getDocument(1)).rejects.toThrow(
          MeilisearchError,
        );
        expect(requestedURLs).toEqual([]);
      },
    );
  });

  describe("deleteDocument", () => {
    test("encodes the document id as a single path segment", async () => {
      await client.index("movies").deleteDocument("../../other");

      expect(requestedURLs).toEqual([
        "http://localhost:7700/indexes/movies/documents/..%2F..%2Fother",
      ]);
    });

    test.for(["", ".", ".."])(
      "rejects the document id %j without sending a request",
      async (documentId) => {
        await expect(
          client.index("movies").deleteDocument(documentId),
        ).rejects.toThrow(MeilisearchError);
        expect(requestedURLs).toEqual([]);
      },
    );
  });
});
