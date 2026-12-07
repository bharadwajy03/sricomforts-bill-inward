import { execSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";

/**
 * Inward Register (Phase 7) against the LOCAL Supabase stack.
 * Each test inserts its own bills straight into the local database, tagged
 * with a unique token in the remarks ("E2R <token>"), and narrows the
 * register to that token so seed data and parallel tests do not interfere.
 */
const PASSWORD = process.env.TEST_PASSWORD ?? "LocalDev2026pass";
const COURIER = "22222222-0000-4000-8000-000000000005";
const uid = () => Math.random().toString(36).slice(2, 8).toUpperCase();

function sql(statement: string) {
  return execSync(`docker exec -i supabase_db_sricomforts-bill-inward psql -U postgres -q -At -v ON_ERROR_STOP=1 -c \"set timezone = 'Asia/Kolkata'\" -f -`, {
    input: statement,
    encoding: "utf8",
  });
}

/** Three courier bills: two inwarded today (one with a Grow Smart no.), one 40 days ago and already matched. */
function seedBills(token: string) {
  const row = (party: string, gs: string | null, amount: string, status: string, ago: number) =>
    `('', now() - interval '${ago} days', '${COURIER}', 'office', 'E2R ${party} ${token}', ${gs ? `'${gs}'` : "null"}, (now() - interval '${ago} days')::date, ${amount}, 'office_cash_upi', '${status}', 'E2R ${token}')`;
  sql(`insert into public.bills (inward_no, inward_at, bill_type_id, applicable_to, party_name, grow_smart_no, bill_date, amount, settlement_mode, status, remarks) values
    ${row("Alpha", `GS-${token}-1`, "1000", "inwarded", 0)},
    ${row("Beta", null, "2500.50", "inwarded", 0)},
    ${row("Gamma", `GS-${token}-3`, "400", "matched_grow_smart", 40)};`);
}

async function signIn(page: Page, username: string) {
  await page.goto("/login");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: /^Welcome,/ })).toBeVisible();
}

const register = (page: Page) => page.locator("main").filter({ has: page.getByRole("heading", { name: "Inward Register" }) });
const count = (page: Page) => register(page).getByTestId("total-count");
const row = (page: Page, party: string) => register(page).getByRole("row").filter({ hasText: party });

test.afterAll(() => {
  try {
    sql("delete from public.bills where remarks like 'E2R %';");
  } catch {
    console.warn("Could not clean up register test bills (is Docker running?).");
  }
});

test("an admin narrows the register with combined filters and exports exactly what is on screen", async ({ page }) => {
  const token = uid();
  seedBills(token);
  await signIn(page, "admin");

  // Typing in the search box puts the filter in the address bar.
  await page.goto("/inward");
  await register(page).getByLabel("Search").fill(token);
  await expect(page).toHaveURL(new RegExp(`[?&]q=${token}`));
  await expect(count(page)).toHaveText("3");
  await expect(register(page).getByTestId("total-amount")).toHaveText("₹3,900.50");

  // Quick date "Today" combines with the search: the 40-day-old bill drops out.
  await register(page).getByRole("button", { name: "Today", exact: true }).click();
  await expect(page).toHaveURL(/[?&]from=\d{4}-\d{2}-\d{2}/);
  await expect(count(page)).toHaveText("2");
  await expect(register(page).getByTestId("total-amount")).toHaveText("₹3,500.50");

  // Grow Smart number filter on top.
  await register(page).getByLabel("Grow Smart No.").fill(`gs-${token}`.toLowerCase());
  await expect(page).toHaveURL(/[?&]gs=/);
  await expect(count(page)).toHaveText("1");
  await expect(row(page, `E2R Alpha ${token}`)).toBeVisible();

  // Filters survive a reload (they live in the URL).
  await page.reload();
  await expect(count(page)).toHaveText("1");
  await expect(register(page).getByLabel("Search")).toHaveValue(token);

  // The export links carry the same filters: CSV has a header plus one bill.
  const csvHref = await register(page).getByRole("link", { name: "CSV" }).getAttribute("href");
  expect(csvHref).toContain(`q=${token}`);
  const csv = await page.request.get(csvHref!);
  expect(csv.status()).toBe(200);
  expect(csv.headers()["content-disposition"]).toMatch(/inward-register-\d{4}-\d{2}-\d{2}\.csv/);
  const lines = (await csv.text()).trim().split("\r\n");
  expect(lines).toHaveLength(2);
  expect(lines[1]).toContain(`E2R Alpha ${token}`);
  expect(lines[1]).toContain("1000.00");

  const xlsxHref = await register(page).getByRole("link", { name: "Excel" }).getAttribute("href");
  const xlsx = await page.request.get(xlsxHref!);
  expect(xlsx.status()).toBe(200);
  expect(xlsx.headers()["content-type"]).toContain("spreadsheetml");

  // Clear filters brings back the whole register.
  await register(page).getByRole("button", { name: "Clear filters" }).click();
  await expect(page).toHaveURL(/\/inward$/);
  await expect(register(page).getByLabel("Search")).toHaveValue("");
});

test("a status filter from the URL, and a clerk's row actions: match, undo, delete (no approval)", async ({ page }) => {
  const token = uid();
  seedBills(token);
  await signIn(page, "clerk");

  await page.goto(`/inward?q=${token}&status=matched_grow_smart`);
  await expect(count(page)).toHaveText("1");
  await expect(row(page, `E2R Gamma ${token}`)).toBeVisible();

  await page.goto(`/inward?q=${token}`);
  await expect(count(page)).toHaveText("3");

  // Without a Grow Smart number the bill cannot be marked as matched.
  await row(page, `E2R Beta ${token}`).getByRole("button", { name: /^Actions for/ }).click();
  await expect(page.getByRole("menuitem", { name: "Matching needs a Grow Smart No." })).toBeDisabled();
  await expect(page.getByRole("menuitem", { name: "Approve for payment" })).toHaveCount(0);
  await page.keyboard.press("Escape");

  // Mark as matched, then undo.
  await row(page, `E2R Alpha ${token}`).getByRole("button", { name: /^Actions for/ }).click();
  await page.getByRole("menuitem", { name: "Mark as matched in Grow Smart" }).click();
  await expect(row(page, `E2R Alpha ${token}`)).toContainText("Matched in Grow Smart");
  await row(page, `E2R Alpha ${token}`).getByRole("button", { name: /^Actions for/ }).click();
  await page.getByRole("menuitem", { name: "Back to Inwarded" }).click();
  await expect(row(page, `E2R Alpha ${token}`)).toContainText("Inwarded");

  // Delete asks first, then the row and the totals go.
  await row(page, `E2R Beta ${token}`).getByRole("button", { name: /^Actions for/ }).click();
  await page.getByRole("menuitem", { name: "Delete bill" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("₹2,500.50");
  await dialog.getByRole("button", { name: "Delete" }).click();
  await expect(count(page)).toHaveText("2");
  await expect(row(page, `E2R Beta ${token}`)).toHaveCount(0);
});

test("an admin can approve from the register", async ({ page }) => {
  const token = uid();
  seedBills(token);
  await signIn(page, "admin");
  await page.goto(`/inward?q=${token}`);
  await expect(count(page)).toHaveText("3");
  await row(page, `E2R Gamma ${token}`).getByRole("button", { name: /^Actions for/ }).click();
  await page.getByRole("menuitem", { name: "Approve for payment" }).click();
  await expect(row(page, `E2R Gamma ${token}`)).toContainText("Approved for Payment");
});
