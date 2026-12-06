import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Resolve main.ts before the bundled main.js
    extensions: [".ts", ".mjs", ".js", ".json"],
  },
  test: {
    environment: "node",
    alias: {
      obsidian: new URL("./tests/__mocks__/obsidian.ts", import.meta.url).pathname,
    },
  },
});
