# Project Rules — Sri Comforts Bill Inward Portal
- Stack: Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui, Supabase.
- Currency: Always format money in Indian Rupees (₹) using `en-IN` locale (e.g., ₹1,25,400.00).
- Dates: Display dates in DD/MM/YYYY format.
- Next.js 16: read [AGENTS.md](AGENTS.md) and the bundled docs in `node_modules/next/dist/docs/` before using a Next.js API (e.g. `middleware.ts` is now `proxy.ts`; Cache Components is on).
- After every feature, run `npm run build` or `npm run typecheck` to verify there are zero TypeScript/build errors before finishing.
- Never leave mock/placeholder buttons; every form must read/write to Supabase.
- File Uploads: Never upload raw image files directly to Supabase Storage. Always route image uploads through `lib/compressFile.ts` (`browser-image-compression`, max 250 KB, max 1600px, JPEG) and display the "Original MB → Compressed KB" badge before upload.
- Tests: `npm test` (unit), `npm run test:e2e` (Playwright), `npm run test:db` and `npm run db:test` (need local Supabase running). Money/date display must go through `lib/format.ts`.
