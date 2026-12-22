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
        "src/app.ts",
        "src/controllers/**/*.ts",
        "src/services/**/*.ts",
        "src/middleware/**/*.ts",
        "../packages/auth/index.js",
      ],
      thresholds: { statements: 71, branches: 71, functions: 71, lines: 71 },
    },
  },
});
