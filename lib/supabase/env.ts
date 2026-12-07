// Public Supabase settings. Both values are safe to expose to the browser;
// access is controlled by Row Level Security. The secret key is never used here.
//
// NEXT_PUBLIC_* values are inlined at build time, so each must be read with its
// full literal name. The key may come under the name this project uses
// (…_PUBLISHABLE_KEY) or the one Vercel's Supabase integration creates (…_ANON_KEY);
// Supabase accepts either key type.

export function supabaseUrl(): string {
  const value = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!value) throw new Error("NEXT_PUBLIC_SUPABASE_URL is not set. Add it in Vercel → Settings → Environment Variables and redeploy.");
  return value;
}

export function supabaseKey(): string {
  const value = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!value) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is not set. Add it in Vercel → Settings → Environment Variables and redeploy.",
    );
  }
  return value;
}
