#!/usr/bin/env node
/**
 * Copies browser-side vendor files into public/vendor so the app never loads
 * code from a third-party CDN at runtime. Runs automatically after `npm install`.
 *
 * browser-image-compression's Web Worker imports its own bundle by URL
 * (default: cdn.jsdelivr.net). lib/compressFile.ts points it here instead.
 */
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const files = [
  [
    "node_modules/browser-image-compression/dist/browser-image-compression.js",
    "public/vendor/browser-image-compression.js",
  ],
];

for (const [from, to] of files) {
  mkdirSync(join(root, dirname(to)), { recursive: true });
  copyFileSync(join(root, from), join(root, to));
  console.log(`vendor: ${to}`);
}
