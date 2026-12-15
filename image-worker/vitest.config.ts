import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/**/*.test.ts"],
    clearMocks: true,
    restoreMocks: true,
    coverage: {
      provider: "v8",
      include: [
        "src/queues/**/*.ts",
        "src/services/**/*.ts",
        "src/types/**/*.ts",
        "src/worker.ts",
      ],
      exclude: ["src/**/*.d.ts", "src/scripts/**/*.ts"],
      thresholds: {
        statements: 71,
        branches: 71,
        functions: 71,
        lines: 71,
      },
    },
  },
});
