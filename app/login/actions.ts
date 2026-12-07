"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isValidUsername, normalizeUsername, usernameToEmail } from "@/lib/auth/username";

export type LoginState = { error?: string; username?: string };

const WRONG_CREDENTIALS = "Incorrect username or password.";

/** Only allow redirects back to a page inside this app. */
function safeNext(value: FormDataEntryValue | null): string {
  const next = typeof value === "string" ? value : "";
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/login") || next.startsWith("/logout")) {
    return "/";
  }
  return next;
}

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const username = normalizeUsername(String(formData.get("username") ?? ""));
  const password = String(formData.get("password") ?? "");

  if (!username || !password) return { error: "Enter your username and password.", username };
  if (!isValidUsername(username)) return { error: WRONG_CREDENTIALS, username };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: usernameToEmail(username),
    password,
  });

  if (error || !data.user) {
    const tooMany = error?.status === 429;
    return { error: tooMany ? "Too many attempts. Please wait a minute and try again." : WRONG_CREDENTIALS, username };
  }

  const { data: profile } = await supabase.from("profiles").select("is_active, must_change_password").eq("id", data.user.id).maybeSingle();
  if (!profile?.is_active) {
    await supabase.auth.signOut();
    return { error: "This account has been deactivated. Please contact the admin.", username };
  }

  // Still on the default password: straight to "choose your own" (no hop via
  // a portal page, which the browser would otherwise remember as a redirect).
  if (profile.must_change_password) redirect("/change-password");
  redirect(safeNext(formData.get("next")));
}
