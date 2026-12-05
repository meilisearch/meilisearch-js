import { getEventListeners } from "node:events";
import { describe, expect, test } from "vitest";
import { parseTaskDocuments, readStreamAsText, sleep } from "../src/utils.js";

describe("sleep", () => {
  test("removes an interval's abort listener before the next interval", async () => {
    const controller = new AbortController();
    const { signal } = controller;

    const firstInterval = sleep(1, signal);
    expect(getEventListeners(signal, "abort")).toHaveLength(1);
    await firstInterval;
    expect(getEventListeners(signal, "abort")).toHaveLength(0);

    const nextInterval = sleep(60_000, signal);
    const reason = new Error("Polling deadline reached");

    controller.abort(reason);
    await expect(nextInterval).rejects.toHaveProperty("cause", reason);
    expect(getEventListeners(signal, "abort")).toHaveLength(0);
  });
});

function streamFromText(
  text: string,
  chunkSize = text.length,
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const bytes = encoder.encode(text);
  let offset = 0;

  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (offset >= bytes.length) {
        controller.close();
        return;
      }

      controller.enqueue(bytes.subarray(offset, offset + chunkSize));
      offset += chunkSize;
    },
  });
}

describe("readStreamAsText", () => {
  test("decodes an empty stream", async () => {
    await expect(readStreamAsText(streamFromText(""))).resolves.toBe("");
  });

  test("decodes UTF-8 text from a single chunk", async () => {
    await expect(readStreamAsText(streamFromText('{"id":1}'))).resolves.toBe(
      '{"id":1}',
    );
  });

  test("decodes UTF-8 text split across multiple chunks", async () => {
    const text = '{"id":1,"title":"café"}';

    await expect(readStreamAsText(streamFromText(text, 4))).resolves.toBe(text);
  });
});

describe("parseTaskDocuments", () => {
  test("returns an empty array for empty or whitespace payloads", () => {
    expect(parseTaskDocuments("")).toEqual([]);
    expect(parseTaskDocuments("   \n  ")).toEqual([]);
  });

  test("parses a JSON array", () => {
    expect(parseTaskDocuments('[{"id":1},{"id":2}]')).toEqual([
      { id: 1 },
      { id: 2 },
    ]);
  });

  test("wraps a single JSON object in an array", () => {
    expect(parseTaskDocuments('{"id":1}')).toEqual([{ id: 1 }]);
  });

  test("parses NDJSON payloads", () => {
    expect(parseTaskDocuments('{"id":1}\n{"id":2}')).toEqual([
      { id: 1 },
      { id: 2 },
    ]);
  });

  test("parses concatenated JSON objects without separators", () => {
    expect(parseTaskDocuments('{"id":1}{"id":2}')).toEqual([
      { id: 1 },
      { id: 2 },
    ]);
  });

  test("parses concatenated JSON objects separated by whitespace", () => {
    expect(parseTaskDocuments('{"id":1} {"id":2}')).toEqual([
      { id: 1 },
      { id: 2 },
    ]);
  });

  test("keeps braces inside string values of concatenated JSON objects", () => {
    const documents = [
      { id: 1, formula: "\\frac{1}{2}" },
      { id: 2, css: "a {} b {color:red}" },
      { id: 3, quote: 'say "}{"', path: "C:\\" },
    ];

    expect(
      parseTaskDocuments(documents.map((doc) => JSON.stringify(doc)).join("")),
    ).toEqual(documents);
  });

  test("throws on a truncated concatenated payload", () => {
    expect(() => parseTaskDocuments('{"id":1}{"id":2')).toThrow(SyntaxError);
  });
});
