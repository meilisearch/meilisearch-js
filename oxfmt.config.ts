import { defineConfig } from "oxfmt";

export default defineConfig({
  printWidth: 80,
  sortPackageJson: false,
  jsdoc: true,
  ignorePatterns: ["tests/env/browser/meilisearch.umd.js", "pnpm-lock.yaml"],
});
