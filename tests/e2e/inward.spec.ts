import { execSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";

/**
 * New Bill Inward / Edit Bill (Phase 6) against the LOCAL Supabase stack.
 * Bills created here carry the remark "E2E" and are removed afterwards
 * through the local database container (bills cannot be deleted once
 * approved through the app).
 */
const PASSWORD = process.env.TEST_PASSWORD ?? "LocalDev2026pass";
const uid = () => Math.random().toString(36).slice(2, 7).toUpperCase();

async function signIn(page: Page, username: string) {
  await page.goto("/login");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: /^Welcome,/ })).toBeVisible();
}

async function openNewBill(page: Page) {
  await page.getByRole("navigation").getByRole("link", { name: "+ New Bill Inward" }).first().click();
  await expect(page.getByRole("heading", { name: "New Bill Inward" })).toBeVisible();
  await expect(page.locator('form[aria-label="New bill inward"][data-ready]')).toBeVisible();
}

/** Opens a searchable dropdown, types, and picks the first match with Enter. */
async function pick(page: Page, label: RegExp | string, search: string) {
  await page.getByRole("combobox", { name: label }).click();
  await page.keyboard.type(search);
  await page.keyboard.press("Enter");
}

test.afterAll(() => {
  const sql = [
    "delete from public.bills where remarks like 'E2E%'",
    "delete from public.bill_types where name like 'E2E %'",
    "delete from public.attachments a where not exists (select 1 from public.bills b where b.attachment_id = a.id) and a.original_filename like 'e2e-%'",
  ].join("; ");
  try {
    execSync(`docker exec supabase_db_sricomforts-bill-inward psql -U postgres -q -c "${sql}"`, { stdio: "ignore" });
  } catch {
    console.warn("Could not clean up E2E bills (is Docker running?).");
  }
});

test("a clerk inwards a petrol bill with the keyboard and goes straight to the next one", async ({ page }) => {
  const gs = `GS-E2E-${uid()}`;
  await signIn(page, "clerk");
  await openNewBill(page);

  // Empty save → the bill type is asked for first.
  await page.keyboard.press("Control+s");
  await expect(page.getByText("Choose the bill type.")).toBeVisible();

  await pick(page, /Bill category/, "petrol");
  // Petrol needs a site: the toggle switched to site and office is disabled.
  await expect(page.getByRole("radio", { name: "Specific Site / Project" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("radio", { name: "Main Office" })).toBeDisabled();
  // Default settlement mode came from the bill type.
  await expect(page.getByRole("combobox", { name: /Payment \/ settlement mode/ })).toHaveText(/Engineer Reimbursement/);

  await pick(page, /Site \/ project/, "gachibowli");
  // Enter-to-advance: focus moved to the engineer field.
  await expect(page.getByRole("combobox", { name: /Engineer \/ staff/ })).toBeFocused();
  await page.keyboard.press("Enter");
  await page.keyboard.type("mahesh");
  await page.keyboard.press("Enter");

  // Mandatory Grow Smart number.
  await page.keyboard.press("Control+s");
  await expect(page.getByText('A Grow Smart Unique Number is mandatory for "Petrol/Fuel Bill" bills.')).toBeVisible();

  await page.getByLabel(/Grow Smart Unique Number/).fill(gs.toLowerCase());
  await page.getByLabel("Bill / invoice no.").fill("HP-7781");
  await page.getByLabel(/Bill date/).fill("t");
  await page.getByLabel(/Bill amount/).focus(); // blur tidies "t" → today
  await expect(page.getByLabel(/Bill date/)).toHaveValue(/^\d{2}\/\d{2}\/\d{4}$/);
  await page.getByLabel(/Bill amount/).fill("2,500.5");
  await expect(page.getByTestId("amount-preview")).toHaveText("₹2,500.50");
  await page.getByLabel("Remarks / notes").fill("E2E petrol");
  await page.keyboard.press("Control+s");

  await expect(page.getByText(/^Bill saved as SC-INW-\d{4}-\d{4,}\.$/)).toBeVisible();
  const inwardNo = (await page.getByTestId("last-inward-no").textContent())!;
  expect(inwardNo).toMatch(/^SC-INW-\d{4}-\d{4,}$/);

  // Ready for the next bill: type, site and date kept; amount and GS cleared.
  await expect(page.getByRole("combobox", { name: /Bill category/ })).toHaveText(/Petrol\/Fuel Bill/);
  await expect(page.getByRole("combobox", { name: /Site \/ project/ })).toHaveText(/Gachibowli/);
  await expect(page.getByLabel(/Grow Smart Unique Number/)).toHaveValue("");
  await expect(page.getByLabel(/Grow Smart Unique Number/)).toBeFocused();
  await expect(page.getByLabel(/Bill amount/)).toHaveValue("");

  // It is listed under "Your recent entries" and opens with the saved values.
  await page.getByTestId("recent-entries").getByRole("link", { name: new RegExp(inwardNo) }).click();
  await expect(page.getByRole("heading", { name: new RegExp(inwardNo) })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByLabel(/Grow Smart Unique Number/)).toHaveValue(gs);
  await expect(page.getByLabel(/Bill amount/)).toHaveValue("2500.5");
  await expect(page.getByTestId("status-history")).toContainText("Inwarded");
});

test("a labour attendance sheet is inwarded like any other bill", async ({ page }) => {
  await signIn(page, "clerk");
  await openNewBill(page);
  await pick(page, /Bill category/, "labour");
  await expect(page.getByRole("combobox", { name: /Bill category/ })).toHaveText(/Labour Attendance/);
  await expect(page.getByRole("combobox", { name: /Payment \/ settlement mode/ })).toHaveText(/Monthly Settlement/);
  await pick(page, /Site \/ project/, "jubilee");
  await pick(page, /Engineer \/ staff/, "srinivas");
  await page.getByLabel(/Bill date/).fill("t");
  await page.getByLabel(/Bill amount/).fill("54000");
  await page.getByLabel("Remarks / notes").fill("E2E labour 6 helpers × 25 days");
  await page.keyboard.press("Control+s");
  await expect(page.getByText(/^Bill saved as SC-INW-\d{4}-\d{4,}\.$/)).toBeVisible();
});

test("a duplicate Grow Smart number is flagged and needs the split box", async ({ page }) => {
  await signIn(page, "clerk");
  await openNewBill(page);
  await pick(page, /Bill category/, "site misc");
  await pick(page, /Site \/ project/, "jubilee");
  await pick(page, /Engineer \/ staff/, "kiran");
  await page.getByLabel(/Grow Smart Unique Number/).fill("GS-2026-8841");

  const warning = page.getByTestId("gs-duplicate");
  await expect(warning).toContainText("GS-2026-8841 is already inwarded");
  await expect(warning).toContainText(/SC-INW-\d{4}-\d{4}/);

  await page.getByLabel(/Bill date/).fill("t");
  await page.getByLabel(/Bill amount/).fill("640");
  await page.getByLabel("Remarks / notes").fill("E2E split");
  await page.keyboard.press("Control+s");
  await expect(page.getByText(/Tick “Multi-bill split”/).first()).toBeVisible();

  await warning.getByRole("checkbox", { name: "Multi-bill split" }).check();
  await page.keyboard.press("Control+s");
  await expect(page.getByText(/^Bill saved as SC-INW-/)).toBeVisible();
});

test("an office utility bill is saved with a compressed photo, then edited and matched", async ({ page }) => {
  await signIn(page, "clerk");
  await openNewBill(page);
  await pick(page, /Bill category/, "water");
  await expect(page.getByRole("radio", { name: "Main Office" })).toHaveAttribute("aria-checked", "true");
  await page.getByLabel(/Utility provider/).fill("Bisleri Water Supply");
  await page.getByLabel(/Bill date/).fill("1/12");
  await page.getByLabel(/Bill amount/).fill("1200");
  await expect(page.getByLabel(/Bill date/)).toHaveValue(/^01\/12\/\d{4}$/);
  await page.getByLabel("Remarks / notes").fill("E2E utility");

  // A 2400×1800 photo → compressed before upload, with the size badge.
  const photo = await page.evaluate(async () => {
    const c = document.createElement("canvas");
    c.width = 2400;
    c.height = 1800;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#f2eee4";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = "#222";
    ctx.font = "90px serif";
    for (let i = 0; i < 14; i++) ctx.fillText(`Water can 20L x${i + 1}   Rs ${(i + 1) * 80}.00`, 120, 200 + i * 110);
    const img = ctx.getImageData(0, 0, c.width, c.height);
    for (let i = 0; i < img.data.length; i += 4) img.data[i] ^= (i * 2654435761) & 15;
    ctx.putImageData(img, 0, 0);
    const blob: Blob = await new Promise((r) => c.toBlob((b) => r(b!), "image/png"));
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let s = "";
    for (const b of bytes) s += String.fromCharCode(b);
    return btoa(s);
  });
  await page.locator('input[type="file"]').first().setInputFiles({
    name: "e2e-water.png",
    mimeType: "image/png",
    buffer: Buffer.from(photo, "base64"),
  });
  await expect(page.getByTestId("compression-badge")).toContainText(/Compressed: .+ → \d+ KB/);

  await page.getByRole("button", { name: "Save & open bill" }).click();
  await expect(page).toHaveURL(/\/inward\/[0-9a-f-]{36}$/);
  await expect(page.getByTestId("existing-attachment")).toContainText("e2e-water.png");

  // The stored file opens through a signed link.
  const popup = page.waitForEvent("popup");
  await page.getByTestId("existing-attachment").getByRole("button", { name: "View" }).click();
  const viewer = await popup;
  await expect(viewer).toHaveURL(/\/storage\/v1\/object\/sign\/bill-attachments\//);
  await viewer.close();

  // Edit: add a Grow Smart number and mark as matched.
  await page.getByLabel(/Grow Smart Unique Number/).fill(`GS-E2E-${uid()}`);
  await page.getByRole("combobox", { name: "Workflow status" }).click();
  await page.getByRole("option", { name: "2. Matched in Grow Smart" }).click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText(/SC-INW-\d{4}-\d{4,} updated\./)).toBeVisible();
  await expect(page.getByTestId("status-history")).toContainText("Inwarded → Matched in Grow Smart");
  await expect(page.getByTestId("status-history")).toContainText("by Local Clerk");
});

test("clerks cannot change approved bills or approve; admins can settle and delete", async ({ page, browser }) => {
  // Seeded bill 0003 is approved for payment.
  await signIn(page, "clerk");
  await page.goto("/inward/88888888-0000-4000-8000-000000000003");
  await expect(page.getByRole("note")).toContainText("can only be changed by an admin");
  await expect(page.getByRole("button", { name: "Save changes" })).toHaveCount(0);
  await expect(page.getByLabel(/Bill amount/)).toBeDisabled();

  // A clerk's status list stops at "Matched".
  await openNewBill(page);
  await page.getByRole("combobox", { name: "Workflow status" }).click();
  await expect(page.getByRole("option")).toHaveText(["1. Inwarded", "2. Matched in Grow Smart"]);
  await page.keyboard.press("Escape");

  // Admin: create, settle (needs date + reference), then delete an unsettled one.
  const adminCtx = await browser.newContext();
  const admin = await adminCtx.newPage();
  await signIn(admin, "admin");
  await openNewBill(admin);
  await pick(admin, /Bill category/, "courier");
  await admin.getByLabel(/Utility provider/).fill("DTDC");
  await admin.getByLabel(/Bill date/).fill("t");
  await admin.getByLabel(/Bill amount/).fill("180");
  await admin.getByLabel("Remarks / notes").fill("E2E admin");
  await admin.getByRole("combobox", { name: "Workflow status" }).click();
  await admin.getByRole("option", { name: "4. Settled / Paid" }).click();
  await admin.getByRole("button", { name: "Save & open bill" }).click();
  await expect(admin.getByText("Enter the settlement date as DD/MM/YYYY.")).toBeVisible();
  await expect(admin.getByText(/Enter the payment reference/)).toBeVisible();
  await admin.getByLabel(/Settlement date/).fill("t");
  await admin.getByLabel(/Payment reference/).fill("CASH-VCH-12");
  await admin.getByRole("button", { name: "Save & open bill" }).click();
  await expect(admin).toHaveURL(/\/inward\/[0-9a-f-]{36}$/);
  await expect(admin.getByTestId("status-history")).toContainText("Settled / Paid");
  // Settled bills cannot be deleted by anyone.
  await expect(admin.getByRole("button", { name: "Delete bill" })).toHaveCount(0);

  // Change it back to inwarded (admin), then delete it.
  await admin.getByRole("combobox", { name: "Workflow status" }).click();
  await admin.getByRole("option", { name: "1. Inwarded" }).click();
  await admin.getByRole("button", { name: "Save changes" }).click();
  await expect(admin.getByText(/updated\./)).toBeVisible();
  await admin.getByRole("button", { name: "Delete bill" }).click();
  await admin.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(admin.getByText(/SC-INW-\d{4}-\d{4,} deleted\./)).toBeVisible();
  await expect(admin).toHaveURL(/\/inward$/); // back to the Inward Register
  await adminCtx.close();
});

test("a new bill type can be added from the inward form and is selected", async ({ page }) => {
  const name = `E2E Tea Snacks ${uid()}`;
  await signIn(page, "clerk");
  await openNewBill(page);
  await page.getByRole("combobox", { name: /Bill category/ }).click();
  await page.getByRole("button", { name: "Add new bill type" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("combobox", { name: "Category" }).click();
  await page.getByRole("option", { name: "Office Bills" }).click();
  await dialog.getByLabel("Bill type name").fill(name);
  await dialog.getByRole("combobox", { name: "Default payment / settlement mode" }).click();
  await page.getByRole("option", { name: "Office Cash/UPI" }).click();
  await dialog.getByRole("button", { name: "Add bill type" }).click();
  await expect(page.getByText("Bill type added.")).toBeVisible();

  await expect(page.getByRole("combobox", { name: /Bill category/ })).toHaveText(new RegExp(name));
  await expect(page.getByRole("combobox", { name: /Payment \/ settlement mode/ })).toHaveText(/Office Cash\/UPI/);
  await page.getByLabel(/Utility provider/).fill("Chai Point");
  await page.getByLabel(/Bill date/).fill("t");
  await page.getByLabel(/Bill amount/).fill("95");
  await page.getByLabel("Remarks / notes").fill("E2E quick-add");
  await page.keyboard.press("Control+s");
  await expect(page.getByText(/^Bill saved as SC-INW-/)).toBeVisible();
});
