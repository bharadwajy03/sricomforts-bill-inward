"use server";

import { redirect } from "next/navigation";
import { changePasswordSchema } from "@/lib/masters/schemas";
import { createClient } from "@/lib/supabase/server";

export type ChangePasswordState = { error?: string; fieldErrors?: Record<string, string> };

/**
 * The signed-in user replaces their own password (public.change_own_password:
 * checks the current one, applies the policy, signs out their other PCs and
 * clears "must change password"). Then back to the portal. (Sign-in sends
 * a flagged user straight here, so no portal page is cached as a redirect.)
 */
export async function changePassword(_prev: ChangePasswordState, formData: FormData): Promise<ChangePasswordState> {
  // Not getSignedInUser(): it is cached per request, and the redirect below
  // renders "/" in this same request, which must see the cleared flag.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const parsed = changePasswordSchema.safeParse({
    current: String(formData.get("current") ?? ""),
    password: String(formData.get("password") ?? ""),
    confirm: String(formData.get("confirm") ?? ""),
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "");
      if (key && !fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return { error: "Please correct the highlighted fields.", fieldErrors };
  }

  const { error } = await supabase.rpc("change_own_password", {
    p_current: parsed.data.current,
    p_new: parsed.data.password,
  });
  if (error) {
    if (error.code === "P0001") {
      const field = /current password/i.test(error.message) ? "current" : "password";
      return { error: error.message, fieldErrors: { [field]: error.message } };
    }
    console.error("[change-password]", error.code);
    return { error: "Could not change the password. Please try again." };
  }

  redirect("/");
}
