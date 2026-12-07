import { execSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";

/**
 * Credit Ledger (Phase 10) against the LOCAL Supabase stack. Each test makes
 * its own contractor ("E2L <token>") with three unpaid bills straight in the
 * local database, and removes them afterwards.
 */
const PASSWORD = process.env.TEST_PASSWORD ?? "LocalDev2026pass";
const CONTRACTOR_BILL = "22222222-0000-4000-8000-000000000009";
const SITE = "44444444-0000-4000-8000-000000000001";
const uid = () => Math.random().toString(36).slice(2, 8).toUpperCase();

function sql(statement: string) {
  return execSync("docker exec -i supabase_db_sricomforts-bill-inward psql -U postgres -q -At -v ON_ERROR_STOP=1 -c \"set timezone = 'Asia/Kolkata'\" -f -", {
    input: statement,
    encoding: "utf8",
  }).trim();
}

/** A contractor with bills of ₹10,000 (approved), ₹2,500.50 and ₹40,000 (inwarded); returns its id. */
function seedContractor(token: string) {
  const id = sql(`insert into public.contractors (name, credit_terms_days) values ('E2L Contractor ${token}', 30) returning id;`);
  const bill = (amount: string, status: string, days: number) =>
    `(now() - interval '${days} days', (now() - interval '${days} days')::date, '${CONTRACTOR_BILL}', 'site', '${SITE}', '${id}', 'B-${token}-${amount}', ${amount}, 'credit_pay_later', '${status}', 'E2L ${token}')`;
  sql(`insert into public.bills (inward_at, bill_date, bill_type_id, applicable_to, site_id, contractor_id, bill_no, amount, settlement_mode, status, remarks) values
    ${bill("10000", "approved_for_payment", 40)}, ${bill("2500.50", "inwarded", 5)}, ${bill("40000", "inwarded", 2)};`);
  return id;
}

async function signIn(page: Page, username: string) {
  await page.goto("/login");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: /^Welcome,/ })).toBeVisible();
}

const detail = (page: Page) => page.getByTestId("party-detail");
const billRow = (page: Page, text: string) => detail(page).getByRole("row").filter({ hasText: text });

test.afterAll(() => {
  try {
    sql(`delete from public.bills where remarks like 'E2L %';
         delete from public.settlements s using public.contractors c where c.id = s.contractor_id and c.name like 'E2L %';
         delete from public.contractors where name like 'E2L %';`);
  } catch {
    console.warn("Could not clean up ledger test data (is Docker running?).");
  }
});

test("an admin settles selected bills of a contractor, then undoes the payment", async ({ page }) => {
  const token = uid();
  seedContractor(token);
  await signIn(page, "admin");

  // Pick the contractor from the list (found by searching).
  await page.getByRole("navigation").getByRole("link", { name: "Credit Ledger" }).click();
  await page.getByLabel("Find a contractor").fill(token);
  await page.getByRole("link", { name: `E2L Contractor ${token}` }).click();
  await expect(detail(page).getByRole("heading", { name: `E2L Contractor ${token}` })).toBeVisible();
  await expect(page.getByTestId("party-outstanding")).toHaveText("₹52,500.50");
  // The oldest bill (40 days) is past the 30-day credit terms.
  await expect(page.getByRole("row").filter({ hasText: `E2L Contractor ${token}` })).toContainText("40 days · terms 30");

  // Tick two bills: the running total follows.
  await billRow(page, "₹10,000.00").click();
  await billRow(page, "₹2,500.50").getByRole("checkbox").click();
  await expect(page.getByTestId("selected-total")).toHaveText("2 selected · ₹12,500.50");

  await detail(page).getByRole("button", { name: "Mark as settled" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("covering 2 bills: ₹12,500.50");
  await expect(dialog.getByRole("note")).toContainText("1 of these bills is not yet approved");

  // Reference is required; the date cannot be in the future.
  await dialog.getByLabel("Payment date *").fill("31/12/2099");
  await dialog.getByRole("button", { name: /^Settle/ }).click();
  await expect(dialog.getByText("Enter the payment reference (UTR, cheque no. or cash voucher).")).toBeVisible();
  await expect(dialog.getByText("The payment date cannot be in the future.")).toBeVisible();

  await dialog.getByLabel("Payment date *").fill("t");
  await dialog.getByLabel("Payment reference *").fill(`UTR-${token}`);
  await dialog.getByLabel("Notes").fill("E2E part payment");
  await dialog.getByRole("button", { name: /^Settle/ }).click();
  await expect(page.getByText(`2 bills settled · ₹12,500.50 · UTR-${token}`)).toBeVisible();
  await expect(dialog).toBeHidden();

  // Outstanding drops at once; the payment is in the history.
  await expect(page.getByTestId("party-outstanding")).toHaveText("₹40,000.00");
  await expect(detail(page).getByRole("heading", { name: "Unpaid bills (1)" })).toBeVisible();
  const history = page.getByTestId("payment-history");
  await expect(history).toContainText(`UTR-${token}`);
  await expect(history).toContainText("2 bills");

  // Undo it: the bills are unpaid again and the record stays, marked as undone.
  await history.getByRole("button", { name: `Undo settlement UTR-${token}` }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Undo settlement" }).click();
  await expect(page.getByText("Settlement undone. 2 bills are back to Approved for Payment.")).toBeVisible();
  await expect(page.getByTestId("party-outstanding")).toHaveText("₹52,500.50");
  await expect(history).toContainText(/Undone by Local Admin/);
  await expect(history.getByRole("button", { name: /^Undo settlement/ })).toHaveCount(0);
});

test("a clerk sees the ledger read-only", async ({ page }) => {
  const token = uid();
  const id = seedContractor(token);
  await signIn(page, "clerk");

  await page.goto(`/ledger?party=contractor:${id}`);
  await expect(page.getByTestId("party-outstanding")).toHaveText("₹52,500.50");
  await expect(detail(page).getByText("Only an admin can record payments.")).toBeVisible();
  await expect(detail(page).getByRole("checkbox")).toHaveCount(0);
  await expect(detail(page).getByRole("button", { name: "Mark as settled" })).toHaveCount(0);

  // Drivers tab lists drivers instead.
  await page.getByRole("link", { name: /^Drivers/ }).click();
  await expect(page).toHaveURL(/tab=drivers/);
  await expect(page.getByRole("columnheader", { name: "Driver" })).toBeVisible();
});
