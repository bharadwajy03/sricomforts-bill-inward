/**
 * Integration test against the LOCAL Supabase stack (npm run db:start).
 * Uses the local test clerk created by scripts/create-users.mjs.
 * Run with: npm run test:db
 */
import { createClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/database.types";
import type { PreparedFile } from "@/lib/compressFile";
import { usernameToEmail } from "@/lib/auth/username";
import { discardAttachment, getAttachmentUrl, uploadAttachment } from "@/lib/uploadAttachment";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const email = usernameToEmail(process.env.TEST_CLERK_USERNAME ?? "clerk");
const password = process.env.TEST_CLERK_PASSWORD ?? "LocalDev2026pass";

const supabase = createClient<Database>(url, key, { auth: { persistSession: false } });

function prepared(bytes: number): PreparedFile {
  const file = new File([new Uint8Array(bytes).fill(0xff)], "bill.jpg", { type: "image/jpeg" });
  return {
    file,
    kind: "image",
    mimeType: "image/jpeg",
    extension: "jpg",
    originalName: "IMG_4021.jpg",
    originalBytes: 4.2 * 1024 * 1024,
    storedBytes: bytes,
    savedPercent: 95.7,
    wasCompressed: true,
  };
}

describe("uploadAttachment (local Supabase)", () => {
  beforeAll(async () => {
    if (!url?.includes("127.0.0.1")) throw new Error("Refusing to run: NEXT_PUBLIC_SUPABASE_URL is not the local stack.");
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(`Sign-in as local test clerk failed: ${error.message}. Run scripts/create-users.mjs first.`);
  });

  it("uploads to a generated path, records sizes, serves a signed URL and cleans up", async () => {
    const att = await uploadAttachment(supabase, prepared(185 * 1024));

    expect(att.path).toMatch(/^\d{4}\/\d{2}\/[0-9a-f-]{36}\.jpg$/);

    const { data: row } = await supabase.from("attachments").select("*").eq("id", att.id).single();
    expect(row).toMatchObject({
      storage_path: att.path,
      mime_type: "image/jpeg",
      original_filename: "IMG_4021.jpg",
      original_size_kb: 4300.8,
      compressed_size_kb: 185,
      was_compressed: true,
    });

    const signed = await getAttachmentUrl(supabase, att.path);
    const res = await fetch(signed);
    expect(res.status).toBe(200);
    expect((await res.arrayBuffer()).byteLength).toBe(185 * 1024);

    await discardAttachment(supabase, att);
    const { data: gone } = await supabase.from("attachments").select("id").eq("id", att.id);
    expect(gone).toEqual([]);
    const { data: files } = await supabase.storage.from("bill-attachments").list(att.path.slice(0, 7));
    expect(files?.some((f) => att.path.endsWith(f.name))).toBe(false);
  });

  it("rejects a file above the 1 MB bucket cap and leaves nothing behind", async () => {
    const before = await supabase.from("attachments").select("id", { count: "exact", head: true });
    await expect(uploadAttachment(supabase, prepared(1.2 * 1024 * 1024))).rejects.toThrow(/could not be uploaded/);
    const after = await supabase.from("attachments").select("id", { count: "exact", head: true });
    expect(after.count).toBe(before.count);
  });
});
