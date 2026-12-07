import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/database.types";

export type AppRole = Database["public"]["Enums"]["app_role"];

export type CurrentUser = {
  id: string;
  username: string;
  fullName: string;
  role: AppRole;
  /** Still on the default password set by an admin (migration 0016). */
  mustChangePassword: boolean;
};

/**
 * The signed-in, active user, even one who must still change the default
 * password. Only the change-password page uses this directly; everything
 * else calls getCurrentUser(). Deduplicated per request.
 */
export const getSignedInUser = cache(async (): Promise<CurrentUser> => {
  // The Supabase SDK reads the clock (token expiry); make this request-time only.
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, username, full_name, role, is_active, must_change_password")
    .eq("id", user.id)
    .maybeSingle();

  // A deactivated user still has a valid session cookie: end it.
  if (!profile || !profile.is_active) redirect("/logout?reason=inactive");

  return {
    id: profile.id,
    username: profile.username,
    fullName: profile.full_name || profile.username,
    role: profile.role,
    mustChangePassword: profile.must_change_password,
  };
});

/**
 * The signed-in portal user (Data Access Layer). Verifies the session with
 * the Auth server and loads the profile; redirects to the login page when
 * there is no valid, active user, and to /change-password while the user
 * still has the default password. Deduplicated per request.
 *
 * Next 16 + Cache Components: call it from a component inside <Suspense>.
 * UI checks are convenience only — RLS in the database is the real guard.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser> => {
  const user = await getSignedInUser();
  if (user.mustChangePassword) redirect("/change-password");
  return user;
});

/** For admin-only pages and server actions. */
export async function requireAdmin(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (user.role !== "admin") redirect("/");
  return user;
}
