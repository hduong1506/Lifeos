import path from "path";
import { defineConfig } from "vitest/config";

/**
 * Integration tests run against a REAL (disposable) Supabase project.
 * They are skipped automatically when TEST_SUPABASE_* env vars are missing.
 */
export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
  test: {
    environment: "node",
    include: ["tests/integration/**/*.test.ts"],
    testTimeout: 30_000,
    hookTimeout: 60_000,
    fileParallelism: false,
  },
});
