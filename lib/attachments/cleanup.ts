import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { ATTACHMENT_BUCKET } from "@/lib/uploadAttachment";

type Client = SupabaseClient<Database>;

export type UnusedFiles = { count: number; sizeKb: number };

/** Files no bill uses, older than a day. Admin only: the database refuses anyone else. */
export async function findUnusedAttachments(supabase: Client) {
  const { data, error } = await supabase.rpc("unused_attachment_files");
  if (error) throw new Error(error.message);
  return data ?? [];
}

export function summarize(files: { size_kb: number | null }[]): UnusedFiles {
  return { count: files.length, sizeKb: files.reduce((s, f) => s + Number(f.size_kb ?? 0), 0) };
}

/**
 * Deletes the unused files from Storage (100 at a time), then their attachment
 * records. A batch whose files could not be deleted keeps its records, so the
 * next clean-up retries it. Paths already missing from Storage count as deleted.
 */
export async function removeUnusedAttachments(supabase: Client): Promise<UnusedFiles & { failed: number }> {
  const unused = await findUnusedAttachments(supabase);
  const done: typeof unused = [];
  let failed = 0;

  for (let i = 0; i < unused.length; i += 100) {
    const batch = unused.slice(i, i + 100);
    const { error } = await supabase.storage.from(ATTACHMENT_BUCKET).remove(batch.map((f) => f.storage_path));
    if (error) {
      failed += batch.length;
      continue;
    }
    const ids = batch.flatMap((f) => (f.attachment_id ? [f.attachment_id] : []));
    if (ids.length) {
      const { error: rowError } = await supabase.from("attachments").delete().in("id", ids);
      if (rowError) {
        failed += batch.length;
        continue;
      }
    }
    done.push(...batch);
  }
  return { ...summarize(done), failed };
}
