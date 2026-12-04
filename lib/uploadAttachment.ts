/**
 * Upload a file prepared by compressFile() and record its metadata.
 *
 *   compressFile(file) → uploadAttachment(supabase, prepared) → save the bill
 *   with attachment_id → if the bill save fails, discardAttachment().
 *
 * The storage path is generated ({yyyy}/{mm}/{uuid}.jpg|pdf in India time),
 * never the user's file name; the bucket policy rejects any other shape.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import type { PreparedFile } from "@/lib/compressFile";
import { todayISO } from "@/lib/format";

export const ATTACHMENT_BUCKET = "bill-attachments";
const SIGNED_URL_SECONDS = 60 * 60;

type Client = SupabaseClient<Database>;

export type UploadedAttachment = {
  id: string;
  path: string;
  mimeType: PreparedFile["mimeType"];
  storedBytes: number;
};

/** Bytes → KB with one decimal, never 0 (the column requires > 0). */
function toKB(bytes: number) {
  return Math.max(0.1, Math.round((bytes / 1024) * 10) / 10);
}

function newStoragePath(extension: PreparedFile["extension"]) {
  const [year, month] = todayISO().split("-");
  return `${year}/${month}/${crypto.randomUUID()}.${extension}`;
}

/** Upload the file and insert its `attachments` row. Throws a user-readable Error. */
export async function uploadAttachment(supabase: Client, prepared: PreparedFile): Promise<UploadedAttachment> {
  const path = newStoragePath(prepared.extension);

  const { error: uploadError } = await supabase.storage.from(ATTACHMENT_BUCKET).upload(path, prepared.file, {
    contentType: prepared.mimeType,
    cacheControl: "3600",
    upsert: false,
  });
  if (uploadError) {
    throw new Error(`The attachment could not be uploaded: ${uploadError.message}`);
  }

  const { data, error: insertError } = await supabase
    .from("attachments")
    .insert({
      storage_path: path,
      mime_type: prepared.mimeType,
      original_filename: prepared.originalName.slice(0, 255),
      original_size_kb: toKB(prepared.originalBytes),
      compressed_size_kb: toKB(prepared.storedBytes),
      was_compressed: prepared.wasCompressed,
    })
    .select("id")
    .single();

  if (insertError || !data) {
    // Don't leave an orphan file behind.
    await supabase.storage.from(ATTACHMENT_BUCKET).remove([path]);
    throw new Error(`The attachment could not be saved: ${insertError?.message ?? "unknown error"}`);
  }

  return { id: data.id, path, mimeType: prepared.mimeType, storedBytes: prepared.storedBytes };
}

/**
 * Remove an uploaded attachment that ended up unused (e.g. the bill save
 * failed). Best effort: errors are logged, not thrown, so the original error
 * shown to the user is preserved.
 */
export async function discardAttachment(supabase: Client, attachment: Pick<UploadedAttachment, "id" | "path">) {
  const { error: rowError } = await supabase.from("attachments").delete().eq("id", attachment.id);
  const { error: fileError } = await supabase.storage.from(ATTACHMENT_BUCKET).remove([attachment.path]);
  if (rowError || fileError) {
    console.warn("Could not fully remove unused attachment", attachment.path, rowError ?? fileError);
  }
}

/** Short-lived link for viewing a private attachment (bucket is not public). */
export async function getAttachmentUrl(supabase: Client, path: string, options: { download?: boolean } = {}) {
  const { data, error } = await supabase.storage
    .from(ATTACHMENT_BUCKET)
    .createSignedUrl(path, SIGNED_URL_SECONDS, options.download ? { download: true } : undefined);
  if (error || !data) throw new Error(`The attachment could not be opened: ${error?.message ?? "unknown error"}`);
  return data.signedUrl;
}
