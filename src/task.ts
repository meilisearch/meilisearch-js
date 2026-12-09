import {
  MeilisearchRequestError,
  MeilisearchTaskTimeOutError,
} from "./errors/index.js";
import type {
  WaitOptions,
  TasksOrBatchesQuery,
  TasksResults,
  Task,
  DeleteOrCancelTasksQuery,
  EnqueuedTask,
  EnqueuedTaskPromise,
  TaskUidOrEnqueuedTask,
  ExtraRequestInit,
  RecordAny,
} from "./types/index.js";
import type { HttpRequests } from "./http-requests.js";
import { parseTaskDocuments, readStreamAsText, sleep } from "./utils.js";

/**
 * Used to identify whether an error is a timeout error in
 * {@link TaskClient.waitForTask}.
 */
const TIMEOUT_ID = Symbol("<task timeout>");

/**
 * How many times a single task polling request is attempted before its
 * transport error is rethrown.
 */
const POLL_REQUEST_ATTEMPTS = 3;

/**
 * Milliseconds multiplied by the attempt number to wait before retrying a
 * failed polling request.
 */
const POLL_RETRY_DELAY = 100;

/**
 * Resolves after `delay` milliseconds, or rejects as soon as `signal` aborts.
 *
 * @remarks
 *   The rejection carries the signal's reason as its `cause`, so a timeout that
 *   expires while waiting between retries reaches the caller of
 *   {@link TaskClient.waitForTask} exactly like one that expires during a
 *   request, and is translated the same way.
 */
function sleepUntilAborted(delay: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const abortError = (): Error =>
      new Error("The task wait was aborted", { cause: signal?.reason });

    if (signal?.aborted === true) {
      reject(abortError());
      return;
    }

    const toId = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, delay);

    const onAbort = (): void => {
      clearTimeout(toId);
      reject(abortError());
    };

    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/**
 * @returns A function which defines an extra function property on a
 *   {@link Promise}, which resolves to {@link EnqueuedTask}, which awaits it
 *   and resolves to a {@link Task}.
 */
function getWaitTaskApplier(
  taskClient: TaskClient,
): (enqueuedTaskPromise: Promise<EnqueuedTask>) => EnqueuedTaskPromise {
  return function (
    enqueuedTaskPromise: Promise<EnqueuedTask>,
  ): EnqueuedTaskPromise {
    return Object.defineProperty(
      enqueuedTaskPromise,
      "waitTask" satisfies keyof Pick<EnqueuedTaskPromise, "waitTask">,
      {
        async value(waitOptions?: WaitOptions): Promise<Task> {
          return await taskClient.waitForTask(
            await enqueuedTaskPromise,
            waitOptions,
          );
        },
      },
    ) as EnqueuedTaskPromise;
  };
}

const getTaskUid = (taskUidOrEnqueuedTask: TaskUidOrEnqueuedTask): number =>
  typeof taskUidOrEnqueuedTask === "number"
    ? taskUidOrEnqueuedTask
    : taskUidOrEnqueuedTask.taskUid;

/**
 * Class for handling tasks.
 *
 * @see {@link https://www.meilisearch.com/docs/reference/api/async-task-management/list-tasks}
 */
export class TaskClient {
  readonly #httpRequest: HttpRequests;
  readonly #defaultTimeout: number;
  readonly #defaultInterval: number;
  readonly #applyWaitTask: ReturnType<typeof getWaitTaskApplier>;

  constructor(httpRequest: HttpRequests, defaultWaitOptions?: WaitOptions) {
    this.#httpRequest = httpRequest;
    this.#defaultTimeout = defaultWaitOptions?.timeout ?? 5_000;
    this.#defaultInterval = defaultWaitOptions?.interval ?? 50;
    this.#applyWaitTask = getWaitTaskApplier(this);
  }

  /** {@link https://www.meilisearch.com/docs/reference/api/async-task-management/get-task} */
  async getTask(
    uid: number,
    // TODO: Need to do this for all other methods: https://github.com/meilisearch/meilisearch-js/issues/1476
    extraRequestInit?: ExtraRequestInit,
  ): Promise<Task> {
    return await this.#httpRequest.get({
      path: `tasks/${encodeURIComponent(uid)}`,
      extraRequestInit,
    });
  }

  /** {@link https://www.meilisearch.com/docs/reference/api/async-task-management/list-tasks} */
  async getTasks(params?: TasksOrBatchesQuery): Promise<TasksResults> {
    return await this.#httpRequest.get({ path: "tasks", params });
  }

  /** {@link https://www.meilisearch.com/docs/reference/api/async-task-management/get-tasks-documents} */
  async getTaskDocuments<D extends RecordAny = RecordAny>(
    uid: number,
    extraRequestInit?: ExtraRequestInit,
  ): Promise<D[]> {
    const stream = await this.#httpRequest.getStream({
      path: `tasks/${encodeURIComponent(uid)}/documents`,
      extraRequestInit,
    });

    const rawDocuments = await readStreamAsText(stream);
    return parseTaskDocuments<D>(rawDocuments);
  }

  /**
   * Wait for an enqueued task to be processed. This is done through polling
   * with {@link TaskClient.getTask}.
   *
   * @remarks
   *   A failed polling request does not end the wait: it is retried a bounded
   *   number of times, since the task itself is unaffected and its answer is
   *   usually available on the next poll. The wait still never exceeds
   *   {@link WaitOptions.timeout}. If an {@link EnqueuedTask} needs to be awaited
   *   instantly, it is recommended to instead use
   *   {@link EnqueuedTaskPromise.waitTask}, which is available on any method
   *   that returns an {@link EnqueuedTaskPromise}.
   */
  async waitForTask(
    taskUidOrEnqueuedTask: TaskUidOrEnqueuedTask,
    options?: WaitOptions,
  ): Promise<Task> {
    const taskUid = getTaskUid(taskUidOrEnqueuedTask);
    const timeout = options?.timeout ?? this.#defaultTimeout;
    const interval = options?.interval ?? this.#defaultInterval;

    const ac = timeout > 0 ? new AbortController() : null;

    const toId =
      ac !== null
        ? setTimeout(() => {
            ac.abort(TIMEOUT_ID);
          }, timeout)
        : undefined;

    try {
      for (;;) {
        const task = await this.#getTaskOrRetry(taskUid, ac?.signal);

        if (task.status !== "enqueued" && task.status !== "processing") {
          return task;
        }

        if (interval > 0) {
          await sleep(interval, ac?.signal);
        }
      }
    } catch (error) {
      throw Object.is((error as Error).cause, TIMEOUT_ID)
        ? new MeilisearchTaskTimeOutError(taskUid, timeout)
        : error;
    } finally {
      // also when `getTask` throws: a pending timer keeps the process alive
      clearTimeout(toId);
    }
  }

  /**
   * Polls a task once, retrying transport failures.
   *
   * @remarks
   *   Only {@link MeilisearchRequestError}s are retried, and never the abort
   *   raised by {@link TaskClient.waitForTask} when its timeout expires: that
   *   one has to reach the caller so it can be translated. Errors answered by
   *   the server are definitive and are rethrown immediately. The delay between
   *   attempts is abortable, so a timeout that expires while waiting for it
   *   ends the wait instead of waiting the delay out.
   */
  async #getTaskOrRetry(uid: number, signal?: AbortSignal): Promise<Task> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.getTask(uid, { signal });
      } catch (error) {
        const isRetryable =
          error instanceof MeilisearchRequestError &&
          !Object.is((error as Error).cause, TIMEOUT_ID);

        if (!isRetryable || attempt >= POLL_REQUEST_ATTEMPTS) {
          throw error;
        }

        await sleepUntilAborted(POLL_RETRY_DELAY * attempt, signal);
      }
    }
  }

  /**
   * Lazily wait for multiple enqueued tasks to be processed.
   *
   * @remarks
   *   In this case {@link WaitOptions.timeout} is the maximum time to wait for
   *   any one task, not for all of the tasks to complete.
   */
  async *waitForTasksIter(
    taskUidsOrEnqueuedTasks:
      | Iterable<TaskUidOrEnqueuedTask>
      | AsyncIterable<TaskUidOrEnqueuedTask>,
    options?: WaitOptions,
  ): AsyncGenerator<Task, void, undefined> {
    for await (const taskUidOrEnqueuedTask of taskUidsOrEnqueuedTasks) {
      yield await this.waitForTask(taskUidOrEnqueuedTask, options);
    }
  }

  /** Wait for multiple enqueued tasks to be processed. */
  async waitForTasks(
    ...params: Parameters<typeof this.waitForTasksIter>
  ): Promise<Task[]> {
    const tasks: Task[] = [];

    for await (const task of this.waitForTasksIter(...params)) {
      tasks.push(task);
    }

    return tasks;
  }

  /** {@link https://www.meilisearch.com/docs/reference/api/async-task-management/cancel-tasks} */
  cancelTasks(params: DeleteOrCancelTasksQuery): EnqueuedTaskPromise {
    return this.#applyWaitTask(
      this.#httpRequest.post({ path: "tasks/cancel", params }),
    );
  }

  /** {@link https://www.meilisearch.com/docs/reference/api/async-task-management/delete-tasks} */
  deleteTasks(params: DeleteOrCancelTasksQuery): EnqueuedTaskPromise {
    return this.#applyWaitTask(
      this.#httpRequest.delete({ path: "tasks", params }),
    );
  }
}

type PickedHttpRequestMethods = Pick<
  HttpRequests,
  "post" | "put" | "patch" | "delete"
>;
export type HttpRequestsWithEnqueuedTaskPromise = {
  [TKey in keyof PickedHttpRequestMethods]: (
    ...params: Parameters<PickedHttpRequestMethods[TKey]>
  ) => EnqueuedTaskPromise;
};

export function getHttpRequestsWithEnqueuedTaskPromise(
  httpRequest: HttpRequests,
  taskClient: TaskClient,
): HttpRequestsWithEnqueuedTaskPromise {
  const applyWaitTask = getWaitTaskApplier(taskClient);

  return {
    post: (...params) => applyWaitTask(httpRequest.post(...params)),
    put: (...params) => applyWaitTask(httpRequest.put(...params)),
    patch: (...params) => applyWaitTask(httpRequest.patch(...params)),
    delete: (...params) => applyWaitTask(httpRequest.delete(...params)),
  };
}
