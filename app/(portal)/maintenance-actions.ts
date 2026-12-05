"use server";

import { refresh } from "next/cache";
import { removeUnusedAttachments } from "@/lib/attachments/cleanup";
import { getCurrentUser } from "@/lib/auth/session";
import { formatKB, formatNumber } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export type MaintenanceResult = { ok: true; message: string } | { ok: false; error: string };

/** Admin: delete attachment files that no bill uses (older than a day). */
export async function cleanUpUnusedAttachments(): Promise<MaintenanceResult> {
  const user = await getCurrentUser();
  if (user.role !== "admin") return { ok: false, error: "Only an admin can clean up attachments." };
  try {
    const supabase = await createClient();
    const result = await removeUnusedAttachments(supabase);
    refresh();
    if (result.failed) {
      return { ok: false, error: `${formatNumber(result.count)} files removed, ${formatNumber(result.failed)} could not be removed. Try again later.` };
    }
    return {
      ok: true,
      message: result.count
        ? `${formatNumber(result.count)} unused ${result.count === 1 ? "file" : "files"} removed (${formatKB(result.sizeKb)} freed).`
        : "Nothing to clean up.",
    };
  } catch (e) {
    console.error("[maintenance]", e);
    return { ok: false, error: "Could not clean up the attachments. Please try again." };
  }
}
