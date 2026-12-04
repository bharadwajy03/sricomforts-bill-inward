# Project Rules — Sri Comforts Bill Inward Portal
- Stack: Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui, Supabase.
- Currency: Always format money in Indian Rupees (₹) using `en-IN` locale (e.g., ₹1,25,400.00).
- Dates: Display dates in DD/MM/YYYY format.
- After every feature, run `npm run build` or `npx tsc --noEmit` to verify there are zero TypeScript/build errors before finishing.
- Never leave mock/placeholder buttons; every form must read/write to Supabase.
- File Uploads: Never upload raw image files directly to Supabase Storage. Always route image uploads through `lib/compressFile.ts` (`browser-image-compression`, max 250 KB, max 1600px, JPEG) and display the "Original MB → Compressed KB" badge before upload.