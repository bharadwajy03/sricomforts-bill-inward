import { execSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";

/**
 * Master Data (Phase 5) against the LOCAL Supabase stack. Records created
 * here are prefixed "E2E" / "e2e" and removed afterwards through the local
 * database container (master data cannot be deleted through the app).
 */
const PASSWORD = process.env.TEST_PASSWORD ?? "LocalDev2026pass";
/** Unique per test run, so repeated or parallel runs never collide. */
const uid = () => Math.random().toString(36).slice(2, 7);

async function signIn(page: Page, username: string, password = PASSWORD) {
  await page.goto("/login");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: /^Welcome,/ })).toBeVisible();
}

async function openMasters(page: Page, tab: string) {
  await page.getByRole("navigation").getByRole("link", { name: "Master Data" }).first().click();
  await expect(page.getByRole("heading", { name: "Master Data" })).toBeVisible();
  await page.getByRole("tab", { name: tab }).click();
}

test.afterAll(() => {
  const sql = [
    "delete from public.bill_types where name like 'E2E %'",
    "delete from public.sites where name like 'E2E %'",
    "delete from public.staff where name like 'E2E %'",
    "delete from public.drivers where name like 'E2E %'",
    "delete from auth.users where email like 'e2e%@users.sricomforts.internal'",
  ].join("; ");
  try {
    execSync(`docker exec supabase_db_sricomforts-bill-inward psql -U postgres -q -c "${sql}"`, { stdio: "ignore" });
  } catch {
    console.warn("Could not clean up E2E master data (is Docker running?).");
  }
});

test("a clerk adds, edits, searches and deactivates a site", async ({ page }) => {
  const RUN = uid();
  await signIn(page, "clerk");
  await openMasters(page, "Sites / Projects");
  await expect(page).toHaveURL(/tab=sites/);
  // Clerks do not manage logins.
  await expect(page.getByRole("tab", { name: "Users" })).toHaveCount(0);

  // Empty form → validation messages, nothing saved.
  await page.getByRole("button", { name: "Add site" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Add site" }).click();
  await expect(dialog.getByText("Site name is required.")).toBeVisible();
  await expect(dialog.getByText("Client name is required.")).toBeVisible();

  const name = `E2E Site ${RUN}`;
  await dialog.getByLabel("Site name").fill(name);
  await dialog.getByLabel("Client name").fill("E2E Client");
  await dialog.getByLabel("Location").fill("Madhapur, Hyderabad");
  await dialog.getByRole("button", { name: "Add site" }).click();
  await expect(page.getByText("Site added.")).toBeVisible();
  await expect(dialog).toBeHidden();

  // Search finds it.
  await page.getByLabel("Search sites").fill(`site ${RUN}`);
  const row = page.getByRole("row", { name: new RegExp(name) });
  await expect(row).toBeVisible();
  await expect(page.getByRole("row")).toHaveCount(2); // header + the one match

  // Duplicate name is refused with a clear message.
  await page.getByRole("button", { name: "Add site" }).click();
  await dialog.getByLabel("Site name").fill(name.toUpperCase());
  await dialog.getByLabel("Client name").fill("Someone else");
  await dialog.getByRole("button", { name: "Add site" }).click();
  await expect(dialog.getByText("A site with this name already exists.")).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel" }).click();

  // Edit: mark completed.
  await row.getByRole("button", { name: `Edit ${name}` }).click();
  await dialog.getByRole("combobox", { name: "Status" }).click();
  await page.getByRole("option", { name: "Completed" }).click();
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Site updated.")).toBeVisible();
  await expect(row.getByText("Completed")).toBeVisible();

  // Deactivate → greyed with an Inactive badge; survives a reload.
  await row.getByRole("switch", { name: `${name} active` }).click();
  await expect(page.getByText("Site deactivated.")).toBeVisible();
  await page.reload();
  await page.getByLabel("Search sites").fill(`site ${RUN}`);
  await expect(page.getByRole("row", { name: new RegExp(name) }).getByText("Inactive")).toBeVisible();
});

test("a clerk adds a bill type with the site and Grow Smart toggles", async ({ page }) => {
  const RUN = uid();
  await signIn(page, "clerk");
  await openMasters(page, "Bill Types");

  await page.getByRole("button", { name: "Add New Bill Type" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("combobox", { name: "Category" }).click();
  await page.getByRole("option", { name: "Site Engineer Bills" }).click();
  const name = `E2E Toll Charges ${RUN}`;
  await dialog.getByLabel("Bill type name").fill(name);
  await dialog.getByRole("switch", { name: "Requires Site Selection?" }).click();
  await dialog.getByRole("switch", { name: "Grow Smart Unique No. mandatory?" }).click();
  await dialog.getByRole("combobox", { name: "Submitted by / party" }).click();
  await page.getByRole("option", { name: "Engineer / Staff" }).click();
  await dialog.getByRole("button", { name: "Add bill type" }).click();
  await expect(page.getByText("Bill type added.")).toBeVisible();

  const row = page.getByRole("row", { name: new RegExp(name) });
  await expect(row.getByRole("cell", { name: "Yes" })).toBeVisible();
  await expect(row.getByText("Mandatory")).toBeVisible();
});

test("staff phone numbers are cleaned up and invalid ones rejected", async ({ page }) => {
  const RUN = uid();
  await signIn(page, "clerk");
  await openMasters(page, "Engineers & Staff");
  await page.getByRole("button", { name: "Add staff member" }).click();
  const dialog = page.getByRole("dialog");
  const name = `E2E Engineer ${RUN}`;
  await dialog.getByLabel("Employee ID").fill(`e2e-${RUN}`);
  await dialog.getByLabel("Name").fill(name);
  await dialog.getByRole("combobox", { name: "Role" }).click();
  await page.getByRole("option", { name: "Site Engineer" }).click();
  await dialog.getByLabel("Mobile number").fill("12345");
  await dialog.getByRole("button", { name: "Add staff member" }).click();
  await expect(dialog.getByText("Enter a 10-digit mobile number (starts with 6–9).")).toBeVisible();

  await dialog.getByLabel("Mobile number").fill("+91 98480-12345");
  await dialog.getByRole("button", { name: "Add staff member" }).click();
  await expect(page.getByText("Staff member added.")).toBeVisible();
  const row = page.getByRole("row", { name: new RegExp(name) });
  await expect(row.getByText("9848012345")).toBeVisible();
  await expect(row.getByText(`E2E-${RUN}`.toUpperCase())).toBeVisible();
});

async function signInRaw(page: Page, username: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

async function changeOwnPassword(page: Page, current: string, next: string) {
  await page.getByRole("link", { name: "Change password" }).click();
  await expect(page.getByRole("heading", { name: "Change password" })).toBeVisible();
  await page.getByLabel("Current password").fill(current);
  await page.getByLabel("New password", { exact: true }).fill(next);
  await page.getByLabel("Type the new password again").fill(next);
  await page.getByRole("button", { name: "Save new password" }).click();
}

test("an admin creates a login with the default password, the user may change it, and the admin resets and deactivates it", async ({
  page,
  browser,
}) => {
  const RUN = uid();
  const OWN = `own${RUN}`; // simple passwords are allowed
  await signIn(page, "admin");
  await openMasters(page, "Users");

  // Own login cannot be deactivated.
  await expect(page.getByRole("row", { name: /admin.*\(you\)/ }).getByRole("switch")).toBeDisabled();

  // No password to type: every new login starts with 123456.
  const username = `e2e${RUN}`;
  await page.getByRole("button", { name: "Add user" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText(/The password will be 123456/)).toBeVisible();
  await expect(dialog.getByLabel("Password")).toHaveCount(0);
  await dialog.getByLabel("Username").fill(`  E2E${RUN} `);
  await dialog.getByLabel("Full name").fill("E2E Temp Clerk");
  await dialog.getByRole("button", { name: "Create login" }).click();

  const creds = page.getByTestId("credentials");
  await expect(creds).toContainText(username);
  await expect(creds).toContainText("123456");
  await page.getByRole("button", { name: "Done" }).click();
  const row = page.getByRole("row", { name: new RegExp(username) });
  await expect(row).toContainText("Default password");

  // The new user signs in with 123456 and can use the portal straight away.
  const other = await browser.newContext();
  const newUser = await other.newPage();
  await signInRaw(newUser, username, "123456");
  await expect(newUser.getByRole("heading", { name: "Welcome, E2E Temp Clerk" })).toBeVisible();
  await newUser.goto("/inward");
  await expect(newUser).toHaveURL(/\/inward$/);

  // Changing it is optional; a mistyped confirmation is refused.
  await newUser.goto("/change-password");
  await newUser.getByLabel("Current password").fill("123456");
  await newUser.getByLabel("New password", { exact: true }).fill(OWN);
  await newUser.getByLabel("Type the new password again").fill(`${OWN}x`);
  await newUser.getByRole("button", { name: "Save new password" }).click();
  await expect(newUser.getByText("The two new passwords do not match.")).toBeVisible();

  await newUser.goto("/");
  await changeOwnPassword(newUser, "123456", OWN);
  await expect(newUser.getByRole("heading", { name: "Welcome, E2E Temp Clerk" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("row", { name: new RegExp(username) })).not.toContainText("Default password");

  // Admin resets it → the user's own password stops working; 123456 works again.
  await row.getByRole("button", { name: `Reset password for ${username}` }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Reset password" }).click();
  await expect(page.getByTestId("credentials")).toContainText("123456");
  await page.getByRole("button", { name: "Done" }).click();
  await expect(row).toContainText("Default password");

  const fresh = await browser.newContext();
  const check = await fresh.newPage();
  await signInRaw(check, username, OWN);
  await expect(check.locator('p[role="alert"]')).toHaveText("Incorrect username or password.");
  await signInRaw(check, username, "123456");
  await expect(check.getByRole("heading", { name: "Welcome, E2E Temp Clerk" })).toBeVisible();

  // Deactivate → the user's open session is ended on the next page load.
  await row.getByRole("switch", { name: `${username} active` }).click();
  await expect(page.getByText("User deactivated and signed out.")).toBeVisible();
  await check.reload();
  await expect(check).toHaveURL(/\/login/);

  await other.close();
  await fresh.close();
});

test("any user can change their own password from the header", async ({ page }) => {
  await signIn(page, "clerk");
  await page.getByRole("link", { name: "Change password" }).click();
  await expect(page.getByRole("heading", { name: "Change password" })).toBeVisible();
  // A wrong current password changes nothing.
  await page.getByLabel("Current password").fill("not-my-password1");
  await page.getByLabel("New password", { exact: true }).fill("Another2026pass");
  await page.getByLabel("Type the new password again").fill("Another2026pass");
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page.getByText("Your current password is not correct.")).toBeVisible();
  await page.getByRole("link", { name: "Back to the portal" }).click();
  await expect(page.getByRole("heading", { name: /^Welcome,/ })).toBeVisible();
});

test("a save after the session has ended goes to the login page", async ({ page, context }) => {
  const RUN = uid();
  await signIn(page, "clerk");
  await openMasters(page, "Drivers");
  await page.getByRole("button", { name: "Add driver" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Driver name").fill(`E2E Driver ${RUN}`);
  await dialog.getByRole("combobox", { name: "Rate / settlement type" }).click();
  await page.getByRole("option", { name: "Per trip" }).click();

  await context.clearCookies(); // session expired / signed out elsewhere
  await dialog.getByRole("button", { name: "Add driver" }).click();
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByLabel("Username")).toBeVisible();
});
