/**
 * {@link https://www.meilisearch.com/docs/reference/api/experimental_features#experimental-features-object}
 *
 * @see `meilisearch::routes::features::RuntimeTogglableFeatures`
 */
export type RuntimeTogglableFeatures = {
  chatCompletions?: boolean | null;
  compositeEmbedders?: boolean | null;
  containsFilter?: boolean | null;
  dynamicSearchRules?: boolean | null;
  editDocumentsByFunction?: boolean | null;
  foreignKeys?: boolean | null;
  getTaskDocumentsRoute?: boolean | null;
  ignoreEmbedderFailure?: boolean | null;
  legacySearch?: boolean | null;
  logsRoute?: boolean | null;
  mcpRoute?: boolean | null;
  metrics?: boolean | null;
  multimodal?: boolean | null;
  network?: boolean | null;
  taskQueueCompactionRoute?: boolean | null;
  tasksStreamingRoute?: boolean | null;
};
