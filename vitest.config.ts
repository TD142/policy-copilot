import { existsSync } from "node:fs";
import { defineConfig } from "vitest/config";

// .env is optional: CI sets the same variables directly.
if (existsSync(".env")) process.loadEnvFile(".env");

export default defineConfig({
  test: {
    include: ["{apps,packages}/*/src/**/*.test.{ts,tsx}"],
    // API test files share one test database and reset it, so they must not run at once.
    fileParallelism: false,
  },
});
