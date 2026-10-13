import {
  baseTestOptions,
  commonExclude,
  integrationInclude,
  integrationTestOptions,
  toolsInclude,
  unitExclude,
  unitInclude,
} from "@crm/config/vitest";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      { test: { ...baseTestOptions, name: "unit", include: unitInclude, exclude: unitExclude } },
      {
        test: { ...integrationTestOptions, name: "integration", include: integrationInclude, exclude: commonExclude },
      },
      { test: { ...baseTestOptions, name: "context-budget", include: toolsInclude, exclude: commonExclude } },
    ],
  },
});
