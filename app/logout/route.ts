import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Ends the session and returns to the login page.
 * POST: the "Sign out" button. GET: used internally when a deactivated user
 * still holds a session (lib/auth/session.ts).
 */
async function signOut(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut();

  const reason = request.nextUrl.searchParams.get("reason");
  const url = new URL("/login", request.url);
  url.searchParams.set("reason", reason === "inactive" ? "inactive" : "signedout");
  return NextResponse.redirect(url, { status: 303 });
}

export const GET = signOut;
export const POST = signOut;
