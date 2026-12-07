#!/usr/bin/env node
/**
 * Create (or update) a portal login with the Supabase Admin API.
 *
 * Staff log in with a USERNAME + password (no email). Internally the user is
 * stored as <username>@users.sricomforts.internal — see lib/auth/username.ts.
 * Public sign-up is disabled, so this script (and later the admin's Users
 * screen) is how accounts are created.
 *
 * It needs the project's SECRET key, so run it only on a trusted machine.
 * Never put that key in .env.local or in the browser.
 *
 * Usage (PowerShell):
 *   $env:SUPABASE_URL="https://<project>.supabase.co"
 *   $env:SUPABASE_SECRET_KEY="<secret key>"
 *   node scripts/create-users.mjs admin ravi "Ravi Kumar"
 *   node scripts/create-users.mjs clerk lakshmi "Lakshmi Prasanna"
 *
 * A strong random password is generated and printed once, unless
 * PORTAL_USER_PASSWORD is set. Running it again for an existing username
 * updates the role/name and, if PORTAL_USER_PASSWORD is set, the password.
 */
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const LOGIN_EMAIL_DOMAIN = "users.sricomforts.internal"; // keep in sync with lib/auth/username.ts
const USERNAME_PATTERN = /^[a-z][a-z0-9._-]{2,29}$/;

const [role, rawUsername, ...nameParts] = process.argv.slice(2);
const username = (rawUsername ?? "").trim().toLowerCase();
const fullName = nameParts.join(" ").trim();

if (!["admin", "clerk"].includes(role) || !USERNAME_PATTERN.test(username)) {
  console.error('Usage: node scripts/create-users.mjs <admin|clerk> <username> "Full Name"');
  console.error("Username: 3–30 characters, starts with a letter; letters, digits, . _ - only.");
  process.exit(1);
}

const url = process.env.SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) {
  console.error("Set SUPABASE_URL and SUPABASE_SECRET_KEY first (see the comment at the top of this file).");
  process.exit(1);
}

function generatePassword() {
  for (;;) {
    const pw = randomBytes(24).toString("base64url").slice(0, 14);
    if (/[a-zA-Z]/.test(pw) && /[0-9]/.test(pw)) return pw;
  }
}

const email = `${username}@${LOGIN_EMAIL_DOMAIN}`;
const supabase = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });

const { data: existing, error: lookupError } = await supabase
  .from("profiles")
  .select("id")
  .eq("username", username)
  .maybeSingle();
if (lookupError) {
  console.error("Could not look up the user:", lookupError.message);
  process.exit(1);
}

if (existing) {
  const { error } = await supabase
    .from("profiles")
    .update({ role, is_active: true, ...(fullName ? { full_name: fullName } : {}) })
    .eq("id", existing.id);
  if (error) {
    console.error("Profile update failed:", error.message);
    process.exit(1);
  }
  if (process.env.PORTAL_USER_PASSWORD) {
    const { error: pwError } = await supabase.auth.admin.updateUserById(existing.id, {
      password: process.env.PORTAL_USER_PASSWORD,
    });
    if (pwError) {
      console.error("Password update failed:", pwError.message);
      process.exit(1);
    }
  }
  console.log(`Updated existing user "${username}" → role ${role}${process.env.PORTAL_USER_PASSWORD ? ", password reset" : ""}.`);
  process.exit(0);
}

const password = process.env.PORTAL_USER_PASSWORD || generatePassword();
const { data: created, error } = await supabase.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
  app_metadata: { role },
  user_metadata: { username, ...(fullName ? { full_name: fullName } : {}) },
});
if (error) {
  console.error("Could not create user:", error.message);
  process.exit(1);
}

// The Auth server applies app_metadata after the row insert, so the sign-up
// trigger always creates an inactive clerk (migration 0018). Set the intended
// role and switch the login on now.
const { error: roleError } = await supabase.from("profiles").update({ role, is_active: true }).eq("id", created.user.id);
if (roleError) {
  console.error(`User created but setting the role to ${role} failed:`, roleError.message);
  process.exit(1);
}

console.log(`Created ${role} "${username}"`);
if (!process.env.PORTAL_USER_PASSWORD) {
  console.log(`Temporary password (shown once): ${password}`);
}
