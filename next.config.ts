import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Dev-only request log: never print Server Action arguments (they include
  // passwords from Master Data → Users).
  logging: { serverFunctions: false },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
