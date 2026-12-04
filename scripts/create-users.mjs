#!/usr/bin/env node
/**
 * Create (or update) portal login users with the Supabase Admin API.
 *
 * Public sign-up is disabled, so this is how the first admin and clerk are
 * created. It needs the project's SECRET / service-role key, so run it only
 * on a trusted machine. Never put that key in .env.local or in the browser.
 *
 * Usage (PowerShell):
 *   $env:SUPABASE_URL="https://<project>.supabase.co"
 *   $env:SUPABASE_SECRET_KEY="<secret or service_role key>"
 *   node scripts/create-users.mjs admin someone@company.com "Full Name"
 *   node scripts/create-users.mjs clerk  someone@company.com "Full Name"
 *
 * A strong random password is generated and printed once, unless
 * PORTAL_USER_PASSWORD is set. The user should change it after first login.
 */
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const [role, email, ...nameParts] = process.argv.slice(2);
const fullName = nameParts.join(" ").trim();

if (!["admin", "clerk"].includes(role) || !email || !email.includes("@")) {
  console.error('Usage: node scripts/create-users.mjs <admin|clerk> <email> "Full Name"');
  process.exit(1);
}

const url = process.env.SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) {
  console.error("Set SUPABASE_URL and SUPABASE_SECRET_KEY first (see the comment at the top of this file).");
  process.exit(1);
}

// 18 chars from a URL-safe alphabet, guaranteed to include letters and digits.
function generatePassword() {
  for (;;) {
    const pw = randomBytes(24).toString("base64url").slice(0, 18);
    if (/[a-zA-Z]/.test(pw) && /[0-9]/.test(pw)) return pw;
  }
}

const password = process.env.PORTAL_USER_PASSWORD || generatePassword();
const supabase = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });

// Find an existing user with this email (small user base → one page is enough).
const { data: list, error: listError } = await supabase.auth.admin.listUsers({ perPage: 1000 });
if (listError) {
  console.error("Could not list users:", listError.message);
  process.exit(1);
}
const existing = list.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());

if (existing) {
  // Role lives in public.profiles; app_metadata is only read at first sign-up.
  const { error } = await supabase
    .from("profiles")
    .update({ role, full_name: fullName || undefined, is_active: true })
    .eq("id", existing.id);
  if (error) {
    console.error("User exists but the profile update failed:", error.message);
    process.exit(1);
  }
  console.log(`Updated existing user ${email} → role ${role}. Password unchanged.`);
  process.exit(0);
}

const { data, error } = await supabase.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
  app_metadata: { role },
  user_metadata: fullName ? { full_name: fullName } : {},
});
if (error) {
  console.error("Could not create user:", error.message);
  process.exit(1);
}

console.log(`Created ${role} ${data.user.email}`);
if (!process.env.PORTAL_USER_PASSWORD) {
  console.log(`Temporary password (shown once): ${password}`);
}
