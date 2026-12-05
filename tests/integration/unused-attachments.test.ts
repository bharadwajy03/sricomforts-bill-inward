/**
 * Integration test against the LOCAL Supabase stack: cleaning up attachment
 * files that no bill uses (Phase 12). Uses the local test admin and clerk.
 * Run with: npm run test:db
 */
import { execSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";
import type { PreparedFile } from "@/lib/compressFile";
import type { Database } from "@/lib/database.types";
import { findUnusedAttachments, removeUnusedAttachments } from "@/lib/attachments/cleanup";
import { usernameToEmail } from "@/lib/auth/username";
import { ATTACHMENT_BUCKET, uploadAttachment } from "@/lib/uploadAttachment";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const password = process.env.TEST_PASSWORD ?? "LocalDev2026pass";
const client = () => createClient<Database>(url, key, { auth: { persistSession: false } });
const admin = client();
const clerk = client();

const psql = (statement: string) =>
  execSync("docker exec -i supabase_db_sricomforts-bill-inward psql -U postgres -q -At -v ON_ERROR_STOP=1", { input: statement, encoding: "utf8" });

function prepared(): PreparedFile {
  const bytes = 20 * 1024;
  return {
    file: new File([new Uint8Array(bytes).fill(0xff)], "bill.jpg", { type: "image/jpeg" }),
    kind: "image",
    mimeType: "image/jpeg",
    extension: "jpg",
    originalName: "abandoned.jpg",
    originalBytes: bytes,
    storedBytes: bytes,
    savedPercent: 0,
    wasCompressed: false,
  };
}

describe("unused attachment clean-up (local Supabase)", () => {
  beforeAll(async () => {
    if (!url?.includes("127.0.0.1")) throw new Error("Refusing to run: NEXT_PUBLIC_SUPABASE_URL is not the local stack.");
    for (const [c, user] of [[admin, "admin"], [clerk, "clerk"]] as const) {
      const { error } = await c.auth.signInWithPassword({ email: usernameToEmail(user), password });
      if (error) throw new Error(`Sign-in as local ${user} failed: ${error.message}`);
    }
  });

  it("is refused for clerks", async () => {
    await expect(findUnusedAttachments(clerk)).rejects.toThrow("Only an admin can clean up attachments.");
  });

  it("leaves fresh uploads alone and removes day-old unused files and their records", async () => {
    const fresh = await uploadAttachment(clerk, prepared());
    const old = await uploadAttachment(clerk, prepared());
    // A file whose record was never written (upload succeeded, then the browser closed).
    const strayPath = `${new Date().getFullYear()}/01/${crypto.randomUUID()}.jpg`;
    const { error: strayError } = await clerk.storage.from(ATTACHMENT_BUCKET).upload(strayPath, prepared().file, { contentType: "image/jpeg" });
    expect(strayError).toBeNull();

    // Backdate both (audit triggers keep created_at, so they are skipped for this one statement).
    psql(`set session_replication_role = replica;
          update public.attachments set created_at = now() - interval '2 days' where id = '${old.id}';
          update storage.objects set created_at = now() - interval '2 days' where name in ('${old.path}', '${strayPath}');`);

    const listed = (await findUnusedAttachments(admin)).map((f) => f.storage_path);
    expect(listed).toEqual(expect.arrayContaining([old.path, strayPath]));
    expect(listed).not.toContain(fresh.path);

    const result = await removeUnusedAttachments(admin);
    expect(result.failed).toBe(0);
    expect(result.count).toBeGreaterThanOrEqual(2);

    const { data: rows } = await admin.from("attachments").select("id").in("id", [old.id, fresh.id]);
    expect(rows?.map((r) => r.id)).toEqual([fresh.id]);
    const objects = psql(`select name from storage.objects where name in ('${old.path}', '${strayPath}', '${fresh.path}');`).trim();
    expect(objects).toBe(fresh.path);

    // Tidy up the fresh one the way the app does after a failed save.
    await clerk.from("attachments").delete().eq("id", fresh.id);
    await clerk.storage.from(ATTACHMENT_BUCKET).remove([fresh.path]);
  });
});
