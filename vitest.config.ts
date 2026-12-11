import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      reporter: ["text", "json-summary", "html"],
      thresholds: {
        lines: 85,
        branches: 80,
        "src/protocol/validator.ts": { lines: 95 },
        "src/events/action.ts": { lines: 95 },
        "src/security/**/*.ts": { lines: 95 },
      },
    },
  },
});
