import { expect, test, type Page } from "@playwright/test";

/**
 * Real-browser checks for lib/compressFile.ts + components/attachment-input.tsx
 * (PRD §3.G, CLAUDE.md upload rule).
 */

type Result = { kind: string; name: string; type: string; originalBytes: number; storedBytes: number; wasCompressed: boolean };

async function readResult(page: Page): Promise<Result | null> {
  return JSON.parse((await page.getByTestId("result").textContent()) || "null");
}

/** Draws a 4000×3000 "phone photo of a bill" (text + grain) and returns JPEG bytes. */
async function makeBillPhoto(page: Page): Promise<Buffer> {
  const base64 = await page.evaluate(async () => {
    const w = 4000;
    const h = 3000;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d")!;
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, "#f4efe6");
    g.addColorStop(1, "#d9d2c3");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#1b1b1b";
    ctx.font = "bold 120px serif";
    ctx.fillText("TAX INVOICE  No. VCP-INV-0981", 200, 300);
    ctx.font = "80px monospace";
    for (let i = 0; i < 22; i++) {
      ctx.fillText(`${String(i + 1).padStart(2, "0")}  Copper pipe 5/8in  x${i + 3}   Rs ${(i + 3) * 1450}.00`, 200, 520 + i * 105);
    }
    ctx.fillText("GSTIN 36AAAAA0000A1Z5     TOTAL Rs 1,25,400.00", 200, 2900);
    // Camera grain so the original is several MB, like a real phone photo.
    const img = ctx.getImageData(0, 0, w, h);
    let seed = 7;
    for (let i = 0; i < img.data.length; i += 4) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      const n = (seed % 41) - 20;
      img.data[i] += n;
      img.data[i + 1] += n;
      img.data[i + 2] += n;
    }
    ctx.putImageData(img, 0, 0);
    const blob: Blob = await new Promise((r) => canvas.toBlob((b) => r(b!), "image/jpeg", 0.95));
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let s = "";
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(s);
  });
  return Buffer.from(base64, "base64");
}

function makePdf(totalBytes: number): Buffer {
  const head = Buffer.from("%PDF-1.4\n% test\n");
  const tail = Buffer.from("\n%%EOF\n");
  return Buffer.concat([head, Buffer.alloc(Math.max(0, totalBytes - head.length - tail.length), 0x20), tail]);
}

test.beforeEach(async ({ page }) => {
  await page.goto("/dev/attachment");
});

test("a multi-MB bill photo is compressed to ≤ 250 KB JPEG, ≤ 1600 px, without any CDN request", async ({ page }) => {
  const external: string[] = [];
  page.on("request", (req) => {
    const url = new URL(req.url());
    if (!["localhost", "127.0.0.1"].includes(url.hostname) && url.protocol.startsWith("http")) external.push(req.url());
  });

  const photo = await makeBillPhoto(page);
  expect(photo.length).toBeGreaterThan(2 * 1024 * 1024);

  await page.locator('input[type="file"]').first().setInputFiles({ name: "IMG_20261205_101500.jpg", mimeType: "image/jpeg", buffer: photo });

  const badge = page.getByTestId("compression-badge");
  await expect(badge).toBeVisible({ timeout: 45_000 });
  await expect(badge).toHaveText(/^Compressed: [\d.]+ MB → \d+ KB \(\d+% saved\)$/);

  const result = await readResult(page);
  expect(result).not.toBeNull();
  expect(result!.type).toBe("image/jpeg");
  expect(result!.name).toBe("IMG_20261205_101500.jpg");
  expect(result!.wasCompressed).toBe(true);
  expect(result!.originalBytes).toBe(photo.length);
  // browser-image-compression targets maxSizeMB; allow a small overshoot but stay far below the 1 MB bucket cap.
  expect(result!.storedBytes).toBeLessThanOrEqual(260 * 1024);

  // Thumbnail → zoom dialog shows the compressed image at ≤ 1600 px.
  await page.getByRole("button", { name: "Zoom in to check the bill is readable" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  const size = await dialog.locator("img").evaluate(async (img: HTMLImageElement) => {
    await img.decode();
    return { w: img.naturalWidth, h: img.naturalHeight };
  });
  expect(Math.max(size.w, size.h)).toBeLessThanOrEqual(1600);
  expect(Math.max(size.w, size.h)).toBeGreaterThanOrEqual(1200);

  expect(external, `unexpected external requests: ${external.join(", ")}`).toEqual([]);
  console.log(`photo ${(photo.length / 1048576).toFixed(1)} MB → ${Math.round(result!.storedBytes / 1024)} KB, ${size.w}×${size.h}; badge: "${await badge.textContent()}"`);
});

test("a PDF over 1 MB is refused with an inline warning", async ({ page }) => {
  await page.locator('input[type="file"]').first().setInputFiles({ name: "big-invoice.pdf", mimeType: "application/pdf", buffer: makePdf(1.6 * 1024 * 1024) });
  await expect(page.locator('p[role="alert"]')).toContainText("PDFs must be 1 MB or smaller");
  expect(await readResult(page)).toBeNull();
});

test("a small PDF is accepted unchanged", async ({ page }) => {
  const pdf = makePdf(300 * 1024);
  await page.locator('input[type="file"]').first().setInputFiles({ name: "invoice.pdf", mimeType: "application/pdf", buffer: pdf });
  await expect(page.getByTestId("compression-badge")).toHaveText("PDF: 300 KB (stored as is)");
  const result = await readResult(page);
  expect(result).toMatchObject({ kind: "pdf", type: "application/pdf", storedBytes: pdf.length, wasCompressed: false });
});

test("unsupported files and iPhone HEIC photos are refused with a clear message", async ({ page }) => {
  const input = page.locator('input[type="file"]').first();
  await input.setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") });
  await expect(page.locator('p[role="alert"]')).toContainText("Only JPG, PNG, WebP photos or PDF files");

  await input.setInputFiles({ name: "IMG_0001.HEIC", mimeType: "image/heic", buffer: Buffer.from("not really heic") });
  await expect(page.locator('p[role="alert"]')).toContainText("HEIC");
  expect(await readResult(page)).toBeNull();
});
