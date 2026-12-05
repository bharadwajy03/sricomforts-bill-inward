import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

// Windows: npm may start Vitest with a lower-case drive letter ("c:\…") while
// modules resolve with an upper-case one ("C:\…"); Vitest then loads twice and
// fails with "Cannot read properties of undefined (reading 'config')".
// Normalising the drive letter keeps every path identical.
const upperDrive = (p: string) => p.replace(/^[a-z]:/, (d) => d.toUpperCase());
const root = upperDrive(fileURLToPath(new URL("./", import.meta.url)));
if (process.platform === "win32" && process.cwd() !== upperDrive(process.cwd())) process.chdir(upperDrive(process.cwd()));

export default defineConfig(({ mode }) => ({
  root,
  resolve: {
    alias: { "@": root },
  },
  test: {
    // `npm test` → fast unit tests; `npm run test:db` → tests that need the local Supabase stack.
    include: mode === "db" ? ["tests/integration/**/*.test.ts"] : ["tests/unit/**/*.test.ts"],
    environment: "node",
    // Integration files share one local database and count its files: run them one at a time.
    fileParallelism: mode !== "db",
    // Loads .env.local (NEXT_PUBLIC_SUPABASE_*) for integration tests.
    env: loadEnv("development", root, ""),
  },
}));
