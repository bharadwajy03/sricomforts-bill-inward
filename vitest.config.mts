import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

export default defineConfig(({ mode }) => ({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./", import.meta.url)) },
  },
  test: {
    // `npm test` → fast unit tests; `npm run test:db` → tests that need the local Supabase stack.
    include: mode === "db" ? ["tests/integration/**/*.test.ts"] : ["tests/unit/**/*.test.ts"],
    environment: "node",
    // Loads .env.local (NEXT_PUBLIC_SUPABASE_*) for integration tests.
    env: loadEnv("development", process.cwd(), ""),
  },
}));
