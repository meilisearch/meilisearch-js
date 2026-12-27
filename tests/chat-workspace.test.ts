import { afterEach, describe, expect, test, vi } from "vitest";
import { Meilisearch } from "../src/index.js";
import type { ChatCompletionRequest } from "../src/types/types.js";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("chat workspace", () => {
  describe("streamCompletion", () => {
    test("posts the streaming request and preserves split SSE data", async () => {
      const firstPart = 'data: {"choices":[{"delta":{"content":"caf';
      const expected = `${firstPart}é"}}]}\n\ndata: [DONE]\n\n`;
      const encoder = new TextEncoder();
      const bytes = encoder.encode(expected);
      const split = encoder.encode(firstPart).length + 1;
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(bytes.subarray(0, split));
          controller.enqueue(bytes.subarray(split));
          controller.close();
        },
      });

      const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
        new Response(body, {
          headers: { "Content-Type": "text/event-stream" },
        }),
      );
      const client = new Meilisearch({ host: "https://meilisearch.example" });
      const request = {
        model: "test-model",
        messages: [{ role: "user", content: "Hello" }],
        stream: true,
        tools: [
          {
            type: "function",
            function: {
              name: "_meiliSearchProgress",
              description: "Reports real-time search progress",
            },
          },
        ],
      } satisfies ChatCompletionRequest;

      const stream = await client.chat("team/help").streamCompletion(request);
      const chunks: string[] = [];
      const decoder = new TextDecoder();
      await stream.pipeTo(
        new WritableStream<Uint8Array>({
          write(chunk) {
            chunks.push(decoder.decode(chunk, { stream: true }));
          },
          close() {
            chunks.push(decoder.decode());
          },
        }),
      );

      expect(fetchSpy).toHaveBeenCalledExactlyOnceWith(
        new URL(
          "https://meilisearch.example/chats/team%2Fhelp/chat/completions",
        ),
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify(request),
        }),
      );
      expect(chunks.join("")).toBe(expected);
    });
  });
});
