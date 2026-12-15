import { getEventListeners } from "node:events";
import {
  afterAll,
  assert,
  beforeEach,
  describe,
  expect,
  test,
  vi,
  type MockInstance,
} from "vitest";
import { HttpRequests } from "../src/http-requests.js";
import { Meilisearch } from "../src/meilisearch.js";
import type { Config } from "../src/types/index.js";
import {
  MeilisearchError,
  MeilisearchRequestError,
  MeilisearchApiError,
  MeilisearchRequestTimeOutError,
} from "../src/errors/index.js";

describe("HttpRequests", () => {
  let fetchSpy: MockInstance<typeof fetch>;

  beforeEach(() => {
    fetchSpy = vi.spyOn(globalThis, "fetch");
    fetchSpy.mockClear();
  });

  afterAll(() => {
    fetchSpy.mockRestore();
  });

  test("should throw error if custom http client returns non-stream for stream request", async () => {
    const customHttpClient = vi
      .fn()
      .mockResolvedValue({ data: "not a stream" });
    const config: Config = {
      host: "http://localhost:7700",
      httpClient: customHttpClient,
    };
    const httpRequests = new HttpRequests(config);

    await expect(
      httpRequests.postStream({ path: "chat", body: {} }),
    ).rejects.toThrow(MeilisearchRequestError);
  });

  test("should return stream from custom http client", async () => {
    const mockStream = new ReadableStream();
    const customHttpClient = vi.fn().mockResolvedValue(mockStream);
    const config: Config = {
      host: "http://localhost:7700",
      httpClient: customHttpClient,
    };
    const httpRequests = new HttpRequests(config);

    const result = await httpRequests.postStream({ path: "chat", body: {} });
    expect(result).toBe(mockStream);
  });

  test("should handle stream error response with body", async () => {
    fetchSpy.mockResolvedValue(
      new Response(JSON.stringify({ message: "Stream error" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const config: Config = { host: "http://localhost:7700" };
    const httpRequests = new HttpRequests(config);

    await expect(
      httpRequests.postStream({ path: "chat", body: {} }),
    ).rejects.toThrow(MeilisearchApiError);
  });

  test("should handle stream error response with empty body", async () => {
    fetchSpy.mockResolvedValue(
      new Response("", {
        status: 400,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const config: Config = { host: "http://localhost:7700" };
    const httpRequests = new HttpRequests(config);

    await expect(
      httpRequests.postStream({ path: "chat", body: {} }),
    ).rejects.toThrow(MeilisearchApiError);
  });

  test("should throw MeilisearchApiError for error response with HTML body", async () => {
    fetchSpy.mockResolvedValue(
      new Response("<html><body>502 Bad Gateway</body></html>", {
        status: 502,
        statusText: "Bad Gateway",
        headers: { "Content-Type": "text/html" },
      }),
    );

    const config: Config = { host: "http://localhost:7700" };
    const httpRequests = new HttpRequests(config);

    const error = await httpRequests
      .get({ path: "indexes" })
      .catch((error: unknown) => error);
    expect(error).toBeInstanceOf(MeilisearchApiError);
    expect((error as MeilisearchApiError).message).toBe("502: Bad Gateway");
    expect((error as MeilisearchApiError).cause).toBeUndefined();
  });

  test("should throw MeilisearchApiError for error response with plain text body", async () => {
    fetchSpy.mockResolvedValue(
      new Response("Service Unavailable", {
        status: 503,
        statusText: "Service Unavailable",
        headers: { "Content-Type": "text/plain" },
      }),
    );

    const config: Config = { host: "http://localhost:7700" };
    const httpRequests = new HttpRequests(config);

    await expect(httpRequests.get({ path: "indexes" })).rejects.toThrow(
      MeilisearchApiError,
    );
  });

  test("should throw SyntaxError for 200 response with HTML body", async () => {
    fetchSpy.mockResolvedValue(
      new Response("<html>ok</html>", {
        status: 200,
        headers: { "Content-Type": "text/html" },
      }),
    );

    const config: Config = { host: "http://localhost:7700" };
    const httpRequests = new HttpRequests(config);

    await expect(httpRequests.get({ path: "indexes" })).rejects.toThrow(
      SyntaxError,
    );
  });

  test("should throw MeilisearchApiError for stream error response with HTML body", async () => {
    fetchSpy.mockResolvedValue(
      new Response("<html><body>502 Bad Gateway</body></html>", {
        status: 502,
        statusText: "Bad Gateway",
        headers: { "Content-Type": "text/html" },
      }),
    );

    const config: Config = { host: "http://localhost:7700" };
    const httpRequests = new HttpRequests(config);

    await expect(
      httpRequests.postStream({ path: "chat", body: {} }),
    ).rejects.toThrow(MeilisearchApiError);
  });

  test("should handle null response body for stream", async () => {
    fetchSpy.mockResolvedValue(
      new Response(null, {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const config: Config = { host: "http://localhost:7700" };
    const httpRequests = new HttpRequests(config);

    await expect(
      httpRequests.postStream({ path: "chat", body: {} }),
    ).rejects.toThrow(MeilisearchError);
    await expect(
      httpRequests.postStream({ path: "chat", body: {} }),
    ).rejects.toThrow(
      "Response body is null - server did not return a readable stream",
    );
  });

  test("should let per-request extraRequestInit override client requestInit", async () => {
    fetchSpy.mockResolvedValue(
      new Response(JSON.stringify({ status: "available" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const config: Config = {
      host: "http://localhost:7700",
      requestInit: { credentials: "omit" },
    };
    const httpRequests = new HttpRequests(config);

    await httpRequests.get({
      path: "health",
      extraRequestInit: { credentials: "include" },
    });

    assert.isDefined(fetchSpy.mock.lastCall);
    const [, init] = fetchSpy.mock.lastCall as [URL, RequestInit];
    expect(init.credentials).toBe("include");
  });

  test("should apply client requestInit as default without per-request override", async () => {
    fetchSpy.mockResolvedValue(
      new Response(JSON.stringify({ status: "available" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const config: Config = {
      host: "http://localhost:7700",
      requestInit: { credentials: "omit" },
    };
    const httpRequests = new HttpRequests(config);

    await httpRequests.get({ path: "health" });

    assert.isDefined(fetchSpy.mock.lastCall);
    const [, init] = fetchSpy.mock.lastCall as [URL, RequestInit];
    expect(init.credentials).toBe("omit");
  });

  test("timeout aborts the request when the caller provides its own signal", async () => {
    // A `fetch` that only settles once the signal it receives is aborted,
    // like the real one.
    fetchSpy.mockImplementation(
      (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener(
            "abort",
            // oxlint-disable-next-line prefer-promise-reject-errors
            () => reject(init.signal?.reason),
            { once: true },
          );
        }),
    );

    const userController = new AbortController();
    const userListener = vi.fn();
    userController.signal.addEventListener("abort", userListener);
    const httpRequests = new HttpRequests({
      host: "http://localhost:7700",
      timeout: 10,
    });

    const error = await httpRequests
      .get({
        path: "health",
        extraRequestInit: { signal: userController.signal },
      })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(MeilisearchRequestError);
    expect((error as MeilisearchRequestError).cause).toBeInstanceOf(
      MeilisearchRequestTimeOutError,
    );
    expect(userController.signal.aborted).toBe(false);
    expect(getEventListeners(userController.signal, "abort")).toEqual([
      userListener,
    ]);
    expect(userListener).not.toHaveBeenCalled();
  }, 2000);

  test("the caller's own signal still aborts the request when a timeout is set", async () => {
    fetchSpy.mockImplementation(
      (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener(
            "abort",
            // oxlint-disable-next-line prefer-promise-reject-errors
            () => reject(init.signal?.reason),
            { once: true },
          );
        }),
    );

    const userController = new AbortController();
    const userListener = vi.fn();
    userController.signal.addEventListener("abort", userListener);
    const httpRequests = new HttpRequests({
      host: "http://localhost:7700",
      timeout: 60_000,
    });

    const pending = httpRequests
      .get({
        path: "health",
        extraRequestInit: { signal: userController.signal },
      })
      .catch((e: unknown) => e);
    userController.abort("stop");

    const error = await pending;
    expect(error).toBeInstanceOf(MeilisearchRequestError);
    expect((error as MeilisearchRequestError).cause).toBe("stop");
    expect(userController.signal.aborted).toBe(true);
    expect(getEventListeners(userController.signal, "abort")).toEqual([
      userListener,
    ]);
    expect(userListener).toHaveBeenCalledOnce();
  });

  describe("post", () => {
    test.each(["fetch", "custom HTTP client"])(
      "removes only its listeners after a successful request with %s",
      async (transport) => {
        const controller = new AbortController();
        const userListener = vi.fn();
        controller.signal.addEventListener("abort", userListener);
        const response = { hits: [] };
        fetchSpy.mockResolvedValue(new Response(JSON.stringify(response)));
        const client = new Meilisearch({
          host: "http://localhost:7700",
          timeout: 60_000,
          httpClient:
            transport === "custom HTTP client"
              ? vi.fn().mockResolvedValue(response)
              : undefined,
        });

        await expect(
          client.index("movies").search("prince", undefined, {
            signal: controller.signal,
          }),
        ).resolves.toEqual(response);

        expect(controller.signal.aborted).toBe(false);
        expect(getEventListeners(controller.signal, "abort")).toEqual([
          userListener,
        ]);
        controller.abort();
        expect(userListener).toHaveBeenCalledOnce();
      },
    );

    test.each(["fetch", "custom HTTP client"])(
      "removes only its listeners after a rejected request with %s",
      async (transport) => {
        const controller = new AbortController();
        const userListener = vi.fn();
        controller.signal.addEventListener("abort", userListener);
        const reason = new Error("Transport failed");
        fetchSpy.mockRejectedValue(reason);
        const client = new Meilisearch({
          host: "http://localhost:7700",
          timeout: 60_000,
          httpClient:
            transport === "custom HTTP client"
              ? vi.fn().mockRejectedValue(reason)
              : undefined,
        });

        const error = await client
          .index("movies")
          .search("prince", undefined, { signal: controller.signal })
          .catch((e: unknown) => e);

        expect(error).toBeInstanceOf(MeilisearchRequestError);
        expect((error as MeilisearchRequestError).cause).toBe(reason);
        expect(controller.signal.aborted).toBe(false);
        expect(getEventListeners(controller.signal, "abort")).toEqual([
          userListener,
        ]);
        controller.abort();
        expect(userListener).toHaveBeenCalledOnce();
      },
    );

    test("does not accumulate listeners when searches reuse a caller signal", async () => {
      const controller = new AbortController();
      const response = { hits: [] };
      const client = new Meilisearch({
        host: "http://localhost:7700",
        timeout: 60_000,
        httpClient: vi.fn().mockResolvedValue(response),
      });

      for (let i = 0; i < 5; i++) {
        await expect(
          client.index("movies").search("prince", undefined, {
            signal: controller.signal,
          }),
        ).resolves.toEqual(response);
      }

      expect(controller.signal.aborted).toBe(false);
      expect(getEventListeners(controller.signal, "abort")).toHaveLength(0);
    });

    test("preserves the caller signal when no timeout is configured", async () => {
      const controller = new AbortController();
      const userListener = vi.fn();
      controller.signal.addEventListener("abort", userListener);
      const client = new Meilisearch({
        host: "http://localhost:7700",
        httpClient: vi.fn().mockResolvedValue({ hits: [] }),
      });

      await expect(
        client.index("movies").search("prince", undefined, {
          signal: controller.signal,
        }),
      ).resolves.toEqual({ hits: [] });

      expect(controller.signal.aborted).toBe(false);
      expect(getEventListeners(controller.signal, "abort")).toEqual([
        userListener,
      ]);
      controller.abort();
      expect(userListener).toHaveBeenCalledOnce();
    });
  });

  describe("get", () => {
    test("cleans up completed requests without changing another pending request's listeners", async () => {
      const firstController = new AbortController();
      const secondController = new AbortController();
      const firstListener = vi.fn();
      const secondListener = vi.fn();
      firstController.signal.addEventListener("abort", firstListener);
      secondController.signal.addEventListener("abort", secondListener);
      let resolveFirstResponse!: (value: unknown) => void;
      const firstResponse = {
        promise: new Promise<unknown>((resolve) => {
          resolveFirstResponse = resolve;
        }),
        resolve: (value: unknown) => resolveFirstResponse(value),
      };
      let resolveSecondResponse!: (value: unknown) => void;
      const secondResponse = {
        promise: new Promise<unknown>((resolve) => {
          resolveSecondResponse = resolve;
        }),
        resolve: (value: unknown) => resolveSecondResponse(value),
      };
      const response = { status: "available" };
      const httpRequests = new HttpRequests({
        host: "http://localhost:7700",
        timeout: 60_000,
        httpClient: vi
          .fn()
          .mockReturnValueOnce(firstResponse.promise)
          .mockReturnValueOnce(secondResponse.promise),
      });

      const firstRequest = httpRequests.get({
        path: "health",
        extraRequestInit: { signal: firstController.signal },
      });
      const secondRequest = httpRequests.get({
        path: "health",
        extraRequestInit: { signal: secondController.signal },
      });
      const secondListeners = getEventListeners(
        secondController.signal,
        "abort",
      );
      firstResponse.resolve(response);
      const firstResult = await firstRequest;
      const firstListenersAfterCompletion = getEventListeners(
        firstController.signal,
        "abort",
      );
      const secondListenersWhilePending = getEventListeners(
        secondController.signal,
        "abort",
      );
      secondResponse.resolve(response);
      const secondResult = await secondRequest;

      expect(firstResult).toEqual(response);
      expect(secondResult).toEqual(response);
      expect(firstListenersAfterCompletion).toEqual([firstListener]);
      expect(secondListenersWhilePending).toEqual(secondListeners);
      expect(getEventListeners(secondController.signal, "abort")).toEqual([
        secondListener,
      ]);
    });
  });

  describe("postStream", () => {
    test("caller abort reaches the transport after postStream resolves", async () => {
      fetchSpy.mockImplementation(() => {
        throw new Error("This test must not perform an HTTP request");
      });
      const caller = new AbortController();
      const reason = new Error("Caller stopped an open response stream");
      const stream = new ReadableStream<Uint8Array>();
      let transportSignal: AbortSignal | undefined;
      const httpRequests = new HttpRequests({
        host: "http://localhost:7700",
        timeout: 60_000,
        httpClient: (_url, init) => {
          if (!init?.signal) {
            throw new Error("The request did not supply a transport signal");
          }
          transportSignal = init.signal;
          return Promise.resolve(stream);
        },
      });

      try {
        await expect(
          httpRequests.postStream({
            path: "chat",
            body: {},
            extraRequestInit: { signal: caller.signal },
          }),
        ).resolves.toBe(stream);
        expect(transportSignal).toBeInstanceOf(AbortSignal);
        expect(transportSignal).not.toBe(caller.signal);

        caller.abort(reason);

        expect(transportSignal?.aborted).toBe(true);
        expect(transportSignal?.reason).toBe(reason);
      } finally {
        await stream.cancel();
      }
    }, 2000);

    test("late caller abort errors the pending response reader through the transport signal", async () => {
      fetchSpy.mockImplementation(() => {
        throw new Error("This test must not perform an HTTP request");
      });
      const caller = new AbortController();
      const reason = new Error("Caller stopped a pending response read");
      let streamController:
        | ReadableStreamDefaultController<Uint8Array>
        | undefined;
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          streamController = controller;
        },
      });
      let transportSignal: AbortSignal | undefined;
      const httpRequests = new HttpRequests({
        host: "http://localhost:7700",
        timeout: 60_000,
        httpClient: (_url, init) => {
          if (!init?.signal) {
            throw new Error("The request did not supply a transport signal");
          }
          const signal = init.signal;
          transportSignal = signal;
          signal.addEventListener(
            "abort",
            () => streamController?.error(signal.reason),
            { once: true },
          );
          return Promise.resolve(stream);
        },
      });
      const returned = await httpRequests.postStream({
        path: "chat",
        body: {},
        extraRequestInit: { signal: caller.signal },
      });
      const reader = returned.getReader();
      const observedRead = reader.read().then(
        (value) => ({ outcome: "resolved", value }),
        (error: unknown) => ({ outcome: "rejected", error }),
      );

      try {
        expect(returned).toBe(stream);
        expect(transportSignal).toBeInstanceOf(AbortSignal);

        caller.abort(reason);

        expect(transportSignal?.aborted).toBe(true);
        expect(transportSignal?.reason).toBe(reason);
        expect(await observedRead).toEqual({
          outcome: "rejected",
          error: reason,
        });
      } finally {
        // Settle the real pending reader if a transport assertion fails.
        streamController?.error(new Error("Response reader test cleanup"));
        await observedRead;
        reader.releaseLock();
      }
    }, 2000);
  });

  describe("Index#searchGet", () => {
    let client: Meilisearch;

    beforeEach(() => {
      fetchSpy.mockResolvedValue(
        new Response(JSON.stringify({ hits: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );
      client = new Meilisearch({ host: "http://localhost:7700" });
    });

    function lastRequestUrl(): URL {
      assert.isDefined(fetchSpy.mock.lastCall);
      const [url] = fetchSpy.mock.lastCall as [URL, RequestInit];
      return url;
    }

    test("translates a hybrid object into hybridEmbedder and hybridSemanticRatio query params", async () => {
      await client.index("movies").searchGet("prince", {
        hybrid: { embedder: "default", semanticRatio: 0.5 },
      });

      const url = lastRequestUrl();

      expect(url.searchParams.get("hybridEmbedder")).toBe("default");
      expect(url.searchParams.get("hybridSemanticRatio")).toBe("0.5");
      expect(url.searchParams.has("hybrid")).toBe(false);
      expect(url.search).not.toContain("object+Object");
    });

    test("keeps a semanticRatio of 0", async () => {
      await client.index("movies").searchGet("prince", {
        hybrid: { embedder: "default", semanticRatio: 0 },
      });

      const url = lastRequestUrl();

      expect(url.searchParams.get("hybridEmbedder")).toBe("default");
      expect(url.searchParams.get("hybridSemanticRatio")).toBe("0");
    });

    test("keeps flat hybridEmbedder and hybridSemanticRatio query params", async () => {
      await client.index("movies").searchGet("prince", {
        vector: [1],
        hybridEmbedder: "default",
        hybridSemanticRatio: 1,
      });

      const url = lastRequestUrl();

      expect(url.searchParams.get("vector")).toBe("1");
      expect(url.searchParams.get("hybridEmbedder")).toBe("default");
      expect(url.searchParams.get("hybridSemanticRatio")).toBe("1");
      expect(url.searchParams.has("hybrid")).toBe(false);
    });
  });
});
