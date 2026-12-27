<p align="center">
  <img src="https://raw.githubusercontent.com/meilisearch/integration-guides/main/assets/logos/meilisearch_js.svg" alt="Meilisearch-JavaScript" width="200" height="200" />
</p>

<h1 align="center">Meilisearch JavaScript</h1>

<h4 align="center">
  <a href="https://github.com/meilisearch/meilisearch">Meilisearch</a> |
  <a href="https://www.meilisearch.com/cloud?utm_campaign=oss&utm_source=github&utm_medium=meilisearch-js&utm_content=nav">Meilisearch Cloud</a> |
  <a href="https://www.meilisearch.com/docs?utm_campaign=oss&utm_source=github&utm_medium=meilisearch-js&utm_content=nav">Documentation</a> |
  <a href="https://dub.sh/meili-discord?utm_campaign=oss&utm_source=github&utm_medium=meilisearch-js">Discord</a> |
  <a href="https://www.meilisearch.com/roadmap">Roadmap</a> |
  <a href="https://www.meilisearch.com/?utm_campaign=oss&utm_source=github&utm_medium=meilisearch-js&utm_content=nav">Website</a> |
  <a href="https://www.meilisearch.com/docs/faq?utm_campaign=oss&utm_source=github&utm_medium=meilisearch-js&utm_content=nav">FAQ</a>
</h4>

<p align="center">
  <a href="https://www.npmjs.com/package/meilisearch"><img src="https://img.shields.io/npm/v/meilisearch.svg" alt="npm version"></a>
  <a href="https://github.com/meilisearch/meilisearch-js/actions"><img src="https://github.com/meilisearch/meilisearch-js/workflows/Tests/badge.svg" alt="Tests"></a>
  <a href="https://codecov.io/gh/meilisearch/meilisearch-js"><img src="https://codecov.io/github/meilisearch/meilisearch-js/coverage.svg?branch=main" alt="Codecov"></a>
  <a href="https://oxc.rs"><img src="https://img.shields.io/badge/styled_with-oxc-000000.svg?logo=oxc&logoColor=white" alt="Oxc"></a>
  <a href="https://github.com/meilisearch/meilisearch-js/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-MIT-informational" alt="License"></a>
  <a href="https://github.com/meilisearch/meilisearch-js/queue"><img alt="Merge Queues enabled" src="https://img.shields.io/badge/Merge_Queues-enabled-%2357cf60?logo=github"></a>
</p>

<p align="center">⚡ The Meilisearch API client written for JavaScript</p>

**Meilisearch JavaScript** is the Meilisearch API client for JavaScript developers.

[Meilisearch](https://www.meilisearch.com?utm_campaign=oss&utm_source=github&utm_medium=meilisearch-js&utm_content=intro) is a search engine for fast, relevant full-text, semantic, and hybrid search. The easiest way to get started and run it in production is [Meilisearch Cloud](https://cloud.meilisearch.com/register?utm_campaign=oss&utm_source=github&utm_medium=meilisearch-js&utm_content=intro): create a project and get your API credentials in minutes, with no servers to deploy, upgrade, or maintain. The engine is open source under the MIT license, so you can also self-host it.

## 📖 Documentation

- [Meilisearch documentation](https://www.meilisearch.com/docs/?utm_campaign=oss&utm_source=github&utm_medium=meilisearch-js&utm_content=docs) — API reference, guides, [Cloud quick start](https://www.meilisearch.com/docs/getting_started/first_project?utm_campaign=oss&utm_source=github&utm_medium=meilisearch-js&utm_content=docs), and [JavaScript SDK quick start](https://www.meilisearch.com/docs/getting_started/sdks/javascript?utm_campaign=oss&utm_source=github&utm_medium=meilisearch-js&utm_content=docs).
- [Client library API reference](https://meilisearch.github.io/meilisearch-js/?utm_campaign=oss&utm_source=github&utm_medium=meilisearch-js&utm_content=docs) — TypeDoc reference for the `meilisearch` package.
- [llms.txt](https://www.meilisearch.com/docs/llms.txt) — machine-readable docs index for LLMs and coding agents.

## ☁️ Get a Meilisearch instance

Before configuring the `meilisearch` client, you need a Meilisearch host URL and an API key:

- **Meilisearch Cloud (recommended):** Managed Meilisearch with no servers to deploy, upgrade, or maintain, plus monitoring, search analytics, and team management. [Start a 14-day trial](https://cloud.meilisearch.com/register?utm_campaign=oss&utm_source=github&utm_medium=meilisearch-js&utm_content=get-started), create a project, and copy your project URL and API key from project settings.

  From the terminal, the [Meilisearch CLI](https://www.meilisearch.com/docs/getting_started/cli?utm_campaign=oss&utm_source=github&utm_medium=meilisearch-js&utm_content=get-started) creates your account and a trial project in one command. It asks no questions, so an AI coding agent can run it for you:

  ```sh
  npm install -g @meilisearch/cli
  meili trial start
  ```

- **Self-hosted (MIT / Enterprise):** Run the open-source engine on your own infrastructure, or scale with Enterprise Edition. See the [local installation guide](https://www.meilisearch.com/docs/resources/self_hosting/getting_started/install_locally?utm_campaign=oss&utm_source=github&utm_medium=meilisearch-js&utm_content=get-started).

Both options run the same engine and expose the same API, so this SDK works identically with either. To move a self-hosted instance to Meilisearch Cloud later, run `meili teleport` from the CLI. See [migrating to Meilisearch Cloud](https://www.meilisearch.com/docs/resources/migration/migrating_cloud?utm_campaign=oss&utm_source=github&utm_medium=meilisearch-js&utm_content=get-started).

## 🔧 Installation

This package is published to [npm](https://www.npmjs.com/package/meilisearch).

Installing with `npm`:

```sh
npm i meilisearch
```

> [!NOTE]
>
> Node.js
> [LTS and Maintenance versions](https://github.com/nodejs/Release?tab=readme-ov-file#release-schedule)
> are supported and tested. Other versions may or may not work.

Other runtimes, like Deno and Bun, aren't tested, but if they do not work with
this package, please open an issue.

## 🚀 Example

```js
import { Meilisearch } from "meilisearch";

const client = new Meilisearch({
  host: "https://ms-url-example.meilisearch.io",
  apiKey: "YOUR_API_KEY",
});

async function main() {
  // Add documents
  const movies = [
    { id: 1, title: "The Matrix", genres: ["Action", "Sci-Fi"], year: 1999 },
    { id: 2, title: "Inception", genres: ["Action", "Thriller"], year: 2010 },
    { id: 3, title: "Interstellar", genres: ["Drama", "Sci-Fi"], year: 2014 },
  ];

  const task = await client.index("movies").addDocuments(movies);
  await client.tasks.waitForTask(task.taskUid);

  // Search
  const results = await client.index("movies").search("inter");
  console.log(results.hits);
}

main();
```

## Import

<details>
<summary><h4>⚠️ If any issues arise importing <code>meilisearch/token</code></h4></summary>

- [TypeScript >= 4.7](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-4-7.html)
  is required
- [`tsconfig.json` has to be set up correctly](https://www.typescriptlang.org/docs/handbook/modules/reference.html#packagejson-exports)
  - take a look at
    [Centralized Recommendations for TSConfig bases](https://github.com/tsconfig/bases?tab=readme-ov-file)

</details>

### `import` syntax

Usage in an ES module environment:

```js
import { Meilisearch } from "meilisearch";

const client = new Meilisearch({
  host: "https://ms-url-example.meilisearch.io",
  apiKey: "YOUR_API_KEY",
});
```

### `<script>` tag

```html
<script type="module">
  import { Meilisearch } from "https://www.unpkg.com/meilisearch";
  const client = new Meilisearch(/* ... */);
  // ...
</script>
```

Keep in mind that each CDN ([JSDELIVR](https://www.jsdelivr.com),
[ESM.SH](https://esm.sh/), etc.) provide more ways to import packages, make sure
to read their documentation.

### `require` syntax

Usage in a back-end node.js or another environment supporting CommonJS modules:

```js
const { Meilisearch } = require("meilisearch");

const client = new Meilisearch({
  host: "https://ms-url-example.meilisearch.io",
  apiKey: "YOUR_API_KEY",
});
```

### React Native

To use `meilisearch-js` with React Native, you must also install [react-native-url-polyfill](https://www.npmjs.com/package/react-native-url-polyfill).

### Deno

Usage in a Deno environment:

```js
import { Meilisearch } from "npm:meilisearch";

const client = new Meilisearch({
  host: "https://ms-url-example.meilisearch.io",
  apiKey: "YOUR_API_KEY",
});
```

## 🤖 Compatibility with Meilisearch

This package guarantees compatibility with [version v1.x of Meilisearch](https://github.com/meilisearch/meilisearch/releases/latest), but some features may not be present. Please check the [issues](https://github.com/meilisearch/meilisearch-js/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22+label%3Aenhancement) for more info.

## ⚙️ Contributing

We welcome all contributions, big and small! If you want to know more about this SDK's development workflow or want to contribute to the repo, please visit our [contributing guidelines](/CONTRIBUTING.md) for detailed instructions.

---

Meilisearch provides and maintains many SDKs and integration tools like this one. We want to provide everyone with an **amazing search experience for any kind of project**. For a full overview of everything we create and maintain, take a look at the [integration-guides](https://github.com/meilisearch/integration-guides) repository.
