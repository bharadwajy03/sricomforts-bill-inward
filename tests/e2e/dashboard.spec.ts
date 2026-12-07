import { execSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";

/**
 * Dashboard (Phase 11) against the LOCAL Supabase stack. The test makes its
 * own bill type ("E2D <token>") with two bills inwarded today, so its figures
 * are known exactly even while other tests add bills in parallel.
 */
const PASSWORD = process.env.TEST_PASSWORD ?? "LocalDev2026pass";
const OFFICE_CATEGORY = "11111111-0000-4000-8000-000000000001";
const uid = () => Math.random().toString(36).slice(2, 8).toUpperCase();

function sql(statement: string) {
  return execSync("docker exec -i supabase_db_sricomforts-bill-inward psql -U postgres -q -At -v ON_ERROR_STOP=1 -c \"set timezone = 'Asia/Kolkata'\" -f -", {
    input: statement,
    encoding: "utf8",
  }).trim();
}

async function signIn(page: Page, username: string) {
  await page.goto("/login");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: /^Welcome,/ })).toBeVisible();
}

test.afterAll(() => {
  try {
    sql(`delete from public.bills b using public.bill_types t where t.id = b.bill_type_id and t.name like 'E2D %';
         delete from public.bill_types where name like 'E2D %';`);
  } catch {
    console.warn("Could not clean up dashboard test data (is Docker running?).");
  }
});

test("dashboard figures follow the period and lead to the matching register view", async ({ page }) => {
  const token = uid();
  const name = `E2D Snacks ${token}`;
  const typeId = sql(
    `insert into public.bill_types (category_id, name, requires_site, party_kind) values ('${OFFICE_CATEGORY}', '${name}', false, 'utility') returning id;`,
  );
  sql(`insert into public.bills (inward_no, bill_type_id, applicable_to, party_name, bill_date, amount, settlement_mode) values
         ('', '${typeId}', 'office', 'E2D Bakery', current_date, 1234.50, 'office_cash_upi'),
         ('', '${typeId}', 'office', 'E2D Bakery', current_date, 765.50, 'office_cash_upi');`);

  await signIn(page, "clerk");

  // "This month" is the default; switch to Today through the period picker.
  const picker = page.getByRole("navigation", { name: "Dashboard period" });
  await expect(picker.getByRole("link", { name: "This month" })).toHaveAttribute("aria-current", "page");
  await picker.getByRole("link", { name: "Today" }).click();
  await expect(page).toHaveURL(/\?period=today$/);
  await expect(picker.getByRole("link", { name: "Today" })).toHaveAttribute("aria-current", "page");

  // The new type has its own bar with the exact total.
  const bars = page.getByTestId("bill-type-bars");
  const bar = bars.getByRole("listitem").filter({ hasText: name });
  await expect(bar).toContainText("₹2,000.00");

  // The site summary total equals the headline figure (same snapshot).
  const kpiTotal = (await page.getByTestId("kpi-total").textContent())!;
  await expect(page.getByTestId("site-summary").getByRole("row", { name: /^Total/ })).toContainText(kpiTotal);

  // Clicking the bar opens the register for that type and day: 2 bills, ₹2,000.00.
  await bar.getByRole("link").click();
  await expect(page).toHaveURL(new RegExp(`/inward\\?from=\\d{4}-\\d{2}-\\d{2}&to=\\d{4}-\\d{2}-\\d{2}&type=${typeId}`));
  await expect(page.getByTestId("total-count")).toHaveText("2");
  await expect(page.getByTestId("total-amount")).toHaveText("₹2,000.00");
});

test("the headline cards open the register and the ledger", async ({ page }) => {
  await signIn(page, "admin");
  await page.getByTestId("kpi-pending-gs").click();
  await expect(page).toHaveURL(/\/inward\?status=inwarded$/);
  await page.goBack();
  await page.getByTestId("kpi-dues").click();
  await expect(page).toHaveURL(/\/ledger$/);
  await expect(page.getByRole("heading", { name: "Credit Ledger" })).toBeVisible();
});

test("an admin cleans up attachment files that no bill uses; clerks never see the notice", async ({ page, browser }) => {
  // A day-old attachment record that no bill points to (its file is already gone, which the clean-up tolerates).
  const path = `2026/01/${crypto.randomUUID()}.jpg`;
  sql(`set session_replication_role = replica;
       insert into public.attachments (storage_path, mime_type, original_filename, original_size_kb, compressed_size_kb, was_compressed, created_at)
       values ('${path}', 'image/jpeg', 'e2e-abandoned.jpg', 900, 180, true, now() - interval '2 days');`);

  const clerkCtx = await browser.newContext();
  const clerk = await clerkCtx.newPage();
  await signIn(clerk, "clerk");
  await expect(clerk.getByTestId("kpis")).toBeVisible();
  await expect(clerk.getByTestId("unused-files")).toHaveCount(0);
  await clerkCtx.close();

  await signIn(page, "admin");
  const notice = page.getByTestId("unused-files");
  await expect(notice).toContainText(/unused attachment files? \(/);
  await notice.getByRole("button", { name: "Clean up" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete unused files" }).click();
  await expect(page.getByText(/unused files? removed \(.+ freed\)\./)).toBeVisible();
  expect(sql(`select count(*) from public.attachments where storage_path = '${path}';`)).toBe("0");
});
