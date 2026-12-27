import type { HttpRequests } from "./http-requests.js";
import type {
  ChatWorkspaceSettings,
  ChatWorkspaceSettingsPayload,
  ChatCompletionRequest,
} from "./types/types.js";

/**
 * Class for handling chat workspaces.
 *
 * @see {@link https://www.meilisearch.com/docs/reference/api/chats/list-chat-workspaces}
 */
export class ChatWorkspace {
  readonly #httpRequest: HttpRequests;
  readonly #workspace: string;

  constructor(httpRequests: HttpRequests, workspace: string) {
    this.#httpRequest = httpRequests;
    this.#workspace = workspace;
  }

  /**
   * Get the settings of a chat workspace.
   *
   * @experimental
   * @see {@link https://www.meilisearch.com/docs/reference/api/chats/get-settings-of-a-chat-workspace}
   */
  async get(): Promise<ChatWorkspaceSettings> {
    return await this.#httpRequest.get({
      path: `chats/${encodeURIComponent(this.#workspace)}/settings`,
    });
  }

  /**
   * Update the settings of a chat workspace.
   *
   * @experimental
   * @see {@link https://www.meilisearch.com/docs/reference/api/chats/update-settings-of-a-chat-workspace}
   */
  async update(
    settings: ChatWorkspaceSettingsPayload,
  ): Promise<ChatWorkspaceSettings> {
    return await this.#httpRequest.patch({
      path: `chats/${encodeURIComponent(this.#workspace)}/settings`,
      body: settings,
    });
  }

  /**
   * Reset the settings of a chat workspace.
   *
   * @experimental
   * @see {@link https://www.meilisearch.com/docs/reference/api/chats/reset-the-settings-of-a-chat-workspace}
   */
  async reset(): Promise<void> {
    await this.#httpRequest.delete({
      path: `chats/${encodeURIComponent(this.#workspace)}/settings`,
    });
  }

  /**
   * Create a chat completion using an OpenAI-compatible interface.
   *
   * Enable the `chatCompletions` experimental feature on the server and
   * configure the workspace's model provider before calling this method. Pass
   * the provider's model ID and set `stream: true`.
   *
   * The returned byte stream contains server-sent events (SSE). Decode it
   * incrementally and use an SSE parser if you need individual events.
   *
   * @example
   *   const stream = await client.chat("help").streamCompletion({
   *     model: "your-provider-model-id",
   *     messages: [{ role: "user", content: "How do I reset my password?" }],
   *     stream: true,
   *   });
   *
   *   const decoder = new TextDecoder();
   *   await stream.pipeTo(
   *     new WritableStream<Uint8Array>({
   *       write(chunk) {
   *         console.log(decoder.decode(chunk, { stream: true }));
   *       },
   *       close() {
   *         const tail = decoder.decode();
   *         if (tail) console.log(tail);
   *       },
   *     }),
   *   );
   *
   * @experimental
   * @see {@link https://www.meilisearch.com/docs/reference/api/chats/request-a-chat-completion}
   */
  async streamCompletion(
    completion: ChatCompletionRequest,
  ): Promise<ReadableStream<Uint8Array>> {
    if (!completion.stream) {
      throw new Error("The SDK only supports streaming");
    }
    return await this.#httpRequest.postStream({
      path: `chats/${encodeURIComponent(this.#workspace)}/chat/completions`,
      body: completion,
    });
  }
}
