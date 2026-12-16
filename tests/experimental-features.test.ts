import { afterAll, test } from "vitest";
import {
  assert,
  clearNetworkTopology,
  getClient,
} from "./utils/meilisearch-test-utils.js";
import type { RuntimeTogglableFeatures } from "../src/index.js";

const ms = await getClient("Master");

afterAll(async () => {
  await clearNetworkTopology(ms);
  await ms.updateExperimentalFeatures({
    chatCompletions: false,
    compositeEmbedders: false,
    containsFilter: false,
    dynamicSearchRules: false,
    editDocumentsByFunction: false,
    foreignKeys: false,
    getTaskDocumentsRoute: false,
    ignoreEmbedderFailure: false,
    legacySearch: false,
    logsRoute: false,
    mcpRoute: false,
    metrics: false,
    multimodal: false,
    network: false,
    taskQueueCompactionRoute: false,
    tasksStreamingRoute: false,
  } satisfies { [TKey in keyof RuntimeTogglableFeatures]-?: false });
});

test(`${ms.updateExperimentalFeatures.name} and ${ms.getExperimentalFeatures.name} methods`, async () => {
  const features: { [TKey in keyof RuntimeTogglableFeatures]-?: true } = {
    chatCompletions: true,
    compositeEmbedders: true,
    containsFilter: true,
    dynamicSearchRules: true,
    editDocumentsByFunction: true,
    foreignKeys: true,
    getTaskDocumentsRoute: true,
    ignoreEmbedderFailure: true,
    legacySearch: true,
    logsRoute: true,
    mcpRoute: true,
    metrics: true,
    multimodal: true,
    network: true,
    taskQueueCompactionRoute: true,
    tasksStreamingRoute: true,
  };

  const updateResponse = await ms.updateExperimentalFeatures(features);
  const getResponse = await ms.getExperimentalFeatures();

  for (const [feature, expectedValue] of Object.entries(features)) {
    assert.propertyVal(
      updateResponse,
      feature,
      expectedValue,
      `Failed on updateResponse for feature: ${feature}`,
    );

    assert.propertyVal(
      getResponse,
      feature,
      expectedValue,
      `Failed on getResponse for feature: ${feature}`,
    );
  }
});
