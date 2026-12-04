import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/lib/database.types";
import { supabaseKey, supabaseUrl } from "./env";

let browserClient: ReturnType<typeof createBrowserClient<Database>> | undefined;

/** Supabase client for Client Components (one shared instance per tab). */
export function createClient() {
  browserClient ??= createBrowserClient<Database>(supabaseUrl(), supabaseKey());
  return browserClient;
}

export type BrowserSupabase = ReturnType<typeof createClient>;
