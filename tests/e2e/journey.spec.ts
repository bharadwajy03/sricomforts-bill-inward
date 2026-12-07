import { execSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";

/**
 * Whole flow through the UI with both roles (Phase 12): a clerk inwards a
 * contractor credit bill and matches it, an admin approves it and pays it in
 * the Credit Ledger, after which the clerk can no longer change it.
 * Uses its own contractor ("E2J <token>"); everything is removed afterwards.
 */
const PASSWORD = process.env.TEST_PASSWORD ?? "LocalDev2026pass";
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

async function pick(page: Page, label: RegExp | string, search: string) {
  await page.getByRole("combobox", { name: label }).click();
  await page.keyboard.type(search);
  await page.keyboard.press("Enter");
}

test.afterAll(() => {
  try {
    sql(`delete from public.bills where remarks like 'E2J %';
         delete from public.settlements s using public.contractors c where c.id = s.contractor_id and c.name like 'E2J %';
         delete from public.contractors where name like 'E2J %';`);
  } catch {
    console.warn("Could not clean up journey test data (is Docker running?).");
  }
});

test("clerk inwards and matches, admin approves and settles, the bill is then locked for the clerk", async ({ page, browser }) => {
  const token = uid();
  const contractor = `E2J Contractor ${token}`;
  const contractorId = sql(`insert into public.contractors (name, credit_terms_days) values ('${contractor}', 30) returning id;`);

  // 1. Clerk inwards the bill with the keyboard-first form.
  await signIn(page, "clerk");
  await page.getByRole("navigation").getByRole("link", { name: "+ New Bill Inward" }).first().click();
  await expect(page.locator('form[aria-label="New bill inward"][data-ready]')).toBeVisible();
  await pick(page, /Bill category/, "contractor credit");
  await pick(page, /Site \/ project/, "gachibowli");
  await pick(page, /Contractor \/ vendor/, token);
  await page.getByLabel(/Grow Smart Unique Number/).fill(`GS-E2J-${token}`);
  await page.getByLabel("Bill / invoice no.").fill(`INV-${token}`);
  await page.getByLabel(/Bill date/).fill("t");
  await page.getByLabel(/Bill amount/).fill("45678.90");
  await page.getByLabel("Remarks / notes").fill(`E2J ${token} copper pipes`);
  await page.keyboard.press("Control+s");
  await expect(page.getByText(/^Bill saved as SC-INW-\d{4}-\d{4,}\.$/)).toBeVisible();
  const inwardNo = (await page.getByTestId("last-inward-no").textContent())!;

  // 2. Clerk finds it in the register and marks it matched in Grow Smart.
  await page.goto(`/inward?q=${inwardNo}`);
  const row = page.getByRole("row").filter({ hasText: inwardNo });
  await expect(row).toContainText("Inwarded");
  await expect(row.getByTestId("inwarded-by")).toHaveText("by Local Clerk");
  await row.getByRole("button", { name: `Actions for ${inwardNo}` }).click();
  await page.getByRole("menuitem", { name: "Mark as matched in Grow Smart" }).click();
  await expect(row).toContainText("Matched in Grow Smart");
  // Clerks cannot approve.
  await row.getByRole("button", { name: `Actions for ${inwardNo}` }).click();
  await expect(page.getByRole("menuitem", { name: "Approve for payment" })).toHaveCount(0);
  await page.keyboard.press("Escape");

  // 3. Admin approves it from the register.
  const adminCtx = await browser.newContext();
  const admin = await adminCtx.newPage();
  await signIn(admin, "admin");
  await admin.goto(`/inward?q=${inwardNo}`);
  const adminRow = admin.getByRole("row").filter({ hasText: inwardNo });
  await adminRow.getByRole("button", { name: `Actions for ${inwardNo}` }).click();
  await admin.getByRole("menuitem", { name: "Approve for payment" }).click();
  await expect(adminRow).toContainText("Approved for Payment");

  // 4. Admin pays it in the Credit Ledger.
  await admin.goto(`/ledger?party=contractor:${contractorId}`);
  await expect(admin.getByTestId("party-outstanding")).toHaveText("₹45,678.90");
  await admin.getByRole("checkbox", { name: `Select ${inwardNo}` }).click();
  await admin.getByRole("button", { name: "Mark as settled" }).click();
  const dialog = admin.getByRole("dialog");
  await expect(dialog.getByRole("note")).toHaveCount(0); // approved, so no warning
  await dialog.getByLabel("Payment reference *").fill(`NEFT-${token}`);
  await dialog.getByRole("button", { name: /^Settle/ }).click();
  await expect(admin.getByTestId("party-outstanding")).toHaveText("₹0.00");

  // 5. The bill's history shows every step, by the right person.
  await admin.goto(`/inward?q=${inwardNo}`);
  await admin.getByRole("link", { name: inwardNo }).click();
  const history = admin.getByTestId("status-history");
  await expect(history).toContainText("Inwarded → Matched in Grow Smart");
  await expect(history).toContainText("Matched in Grow Smart → Approved for Payment");
  await expect(history).toContainText("Approved for Payment → Settled / Paid");
  await expect(history).toContainText("by Local Clerk");
  await expect(history).toContainText("by Local Admin");
  await adminCtx.close();

  // 6. The clerk now sees it settled and read-only.
  await page.goto(`/inward?q=${inwardNo}`);
  await expect(row).toContainText("Settled / Paid");
  await page.getByRole("link", { name: inwardNo }).click();
  await expect(page.getByRole("note")).toContainText("can only be changed by an admin");
  await expect(page.getByRole("button", { name: "Save changes" })).toHaveCount(0);
});
