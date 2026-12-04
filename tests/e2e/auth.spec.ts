import { expect, test, type Page } from "@playwright/test";

/**
 * Username login, redirects, roles and sign-out against the LOCAL Supabase
 * stack. Needs the local users from scripts/create-users.mjs
 * (admin / clerk, password from TEST_PASSWORD or the local default).
 */
const PASSWORD = process.env.TEST_PASSWORD ?? "LocalDev2026pass";

async function signIn(page: Page, username: string, password = PASSWORD) {
  await page.goto("/login");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("signed-out visitors are sent to the login page", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "Bill Inward Portal" })).toBeVisible();
  await expect(page.getByLabel("Username")).toBeFocused();
  // Basic page: no email field, no sign-up, no reset-by-email.
  await expect(page.getByLabel(/email/i)).toHaveCount(0);
  await expect(page.getByText("Forgot your password? Ask the admin.")).toBeVisible();
});

test("a wrong password shows a clear error and keeps the username", async ({ page }) => {
  await signIn(page, "clerk", "wrong-password-1");
  await expect(page.locator('p[role="alert"]')).toHaveText("Incorrect username or password.");
  await expect(page.getByLabel("Username")).toHaveValue("clerk");
  await expect(page).toHaveURL(/\/login$/);
});

test("usernames are not case-sensitive", async ({ page }) => {
  await signIn(page, "  CLERK ");
  await expect(page.getByRole("heading", { name: "Welcome, Local Clerk" })).toBeVisible();
});

test("clerk signs in, sees the shell with a clerk badge, and signs out", async ({ page }) => {
  await signIn(page, "clerk");
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { name: "Welcome, Local Clerk" })).toBeVisible();
  await expect(page.getByText("signed in as an inward clerk")).toBeVisible();

  const header = page.getByRole("banner");
  await expect(header.getByText("clerk", { exact: true }).last()).toBeVisible();
  await expect(header.getByRole("img", { name: "Sri Comforts" })).toBeVisible();

  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Dashboard" })).toHaveAttribute("aria-current", "page");
  // Clerks maintain master data too (decision 8).
  await expect(nav.getByRole("link", { name: "Master Data" })).toBeVisible();

  // Signed-in users visiting /login go back to the dashboard.
  await page.goto("/login");
  await expect(page).toHaveURL("/");

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login\?reason=signedout$/);
  await expect(page.getByText("You have been signed out.")).toBeVisible();

  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
});

test("admin signs in with an admin badge", async ({ page }) => {
  await signIn(page, "admin");
  await expect(page.getByRole("heading", { name: "Welcome, Local Admin" })).toBeVisible();
  await expect(page.getByText("signed in as an admin")).toBeVisible();
  await expect(page.getByRole("banner").getByText("admin", { exact: true }).last()).toBeVisible();
});

test("on a phone the menu opens as a slide-out panel", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, "clerk");
  await expect(page.getByRole("heading", { name: "Welcome, Local Clerk" })).toBeVisible();
  await expect(page.locator("aside")).toBeHidden();
  await page.getByRole("button", { name: "Open menu" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("link", { name: "Dashboard" })).toBeVisible();
});

test("signing out on one PC does not sign the same login out on another", async ({ browser }) => {
  const pcA = await browser.newContext();
  const pcB = await browser.newContext();
  const a = await pcA.newPage();
  const b = await pcB.newPage();
  await signIn(a, "clerk");
  await signIn(b, "clerk");
  await expect(a.getByRole("heading", { name: "Welcome, Local Clerk" })).toBeVisible();
  await expect(b.getByRole("heading", { name: "Welcome, Local Clerk" })).toBeVisible();

  await a.getByRole("button", { name: "Sign out" }).click();
  await expect(a).toHaveURL(/\/login\?reason=signedout$/);

  await b.reload();
  await expect(b.getByRole("heading", { name: "Welcome, Local Clerk" })).toBeVisible();
  await pcA.close();
  await pcB.close();
});
