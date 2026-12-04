/**
 * Username ↔ internal auth email (owner decision: staff log in with a
 * username, no email). Supabase Auth requires an email-shaped identifier,
 * so `ravi` is stored as `ravi@users.sricomforts.internal`. No mail is ever
 * sent to it. Keep in sync with supabase/migrations/…07_usernames.sql and
 * scripts/create-users.mjs.
 */
export const LOGIN_EMAIL_DOMAIN = "users.sricomforts.internal";

/** 3–30 chars, starts with a letter; letters, digits, dot, underscore, hyphen. */
export const USERNAME_PATTERN = /^[a-z][a-z0-9._-]{2,29}$/;

export function normalizeUsername(input: string): string {
  return input.trim().toLowerCase();
}

export function isValidUsername(username: string): boolean {
  return USERNAME_PATTERN.test(username);
}

export function usernameToEmail(username: string): string {
  return `${normalizeUsername(username)}@${LOGIN_EMAIL_DOMAIN}`;
}
