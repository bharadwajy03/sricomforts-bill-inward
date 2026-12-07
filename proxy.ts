import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/lib/database.types";
import { supabaseKey, supabaseUrl } from "@/lib/supabase/env";

/**
 * Runs before every page request (Next 16 "proxy", formerly middleware):
 *  1. refreshes the Supabase session cookie, and
 *  2. sends signed-out visitors to /login (and signed-in users away from it).
 * Pages still verify the user themselves (lib/auth/session.ts) and the
 * database enforces access with RLS.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    supabaseUrl(),
    supabaseKey(),
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
          // Responses that set auth cookies must never be cached by a CDN.
          for (const [key, value] of Object.entries(headers ?? {})) response.headers.set(key, value);
        },
      },
    },
  );

  // Do not run code between createServerClient and getUser (Supabase SSR rule).
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname, search } = request.nextUrl;
  const isLogin = pathname === "/login";
  const isLogout = pathname === "/logout";

  // Server Action calls (forms that save) are let through: each action checks
  // the user itself and, when the session has expired, redirects to /login in
  // a way the browser follows. Redirecting the POST here would surface as a
  // network error instead. RLS still guards every query.
  const isServerAction = request.method === "POST" && request.headers.has("next-action");

  if (!user && !isLogin && !isLogout && !isServerAction) {
    return redirectKeepingCookies(request, response, "/login", pathname !== "/" ? pathname + search : null);
  }
  if (user && isLogin) {
    return redirectKeepingCookies(request, response, "/", null);
  }
  return response;
}

function redirectKeepingCookies(request: NextRequest, from: NextResponse, path: string, next: string | null) {
  const url = request.nextUrl.clone();
  url.pathname = path;
  url.search = next ? `?next=${encodeURIComponent(next)}` : "";
  const redirect = NextResponse.redirect(url);
  for (const cookie of from.cookies.getAll()) redirect.cookies.set(cookie);
  from.headers.forEach((value, key) => {
    if (key.toLowerCase() === "cache-control") redirect.headers.set(key, value);
  });
  return redirect;
}

export const config = {
  // Skip static assets, the self-hosted vendor script, the logo and the dev-only test page.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|brand/|vendor/|dev/|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)"],
};
