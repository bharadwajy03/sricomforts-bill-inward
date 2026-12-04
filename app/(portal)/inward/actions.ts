"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { isLockedFor, makeBillSchema, type BillStatus, type BillTypeRule } from "@/lib/bills/schema";
import { createClient } from "@/lib/supabase/server";
import { ATTACHMENT_BUCKET } from "@/lib/uploadAttachment";

/**
 * Bill inward writes. Validated here with the same rules as the form, then
 * written with the user's own session: RLS plus the bills triggers
 * (validate_bill, enforce_bill_workflow) remain the final authority.
 *
 * Attachments are uploaded from the browser first (compressFile →
 * uploadAttachment); these actions only link them, and remove an attachment
 * that a bill no longer uses.
 */

export type BillActionResult =
  | { ok: true; id: string; inwardNo: string; message: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

export type AttachmentChange = { mode: "keep" } | { mode: "set"; id: string } | { mode: "remove" };

type Supabase = Awaited<ReturnType<typeof createClient>>;

const idSchema = z.uuid();

async function loadBillTypes(supabase: Supabase) {
  const { data, error } = await supabase
    .from("bill_types")
    .select("id, name, requires_site, grow_smart_requirement, party_kind, is_attendance, is_active");
  if (error) throw new Error(error.message);
  return new Map<string, BillTypeRule>(data.map((t) => [t.id, t]));
}

function invalid(error: z.ZodError): BillActionResult {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "");
    if (key && !fieldErrors[key]) fieldErrors[key] = issue.message;
  }
  return { ok: false, error: "Please correct the highlighted fields.", fieldErrors };
}

function dbFailure(error: { code?: string; message: string }): BillActionResult {
  if (error.code === "23505" && error.message.includes("bills_grow_smart_unique")) {
    const message =
      "This Grow Smart number is already inwarded. If one Grow Smart claim covers several physical bills, tick “Multi-bill split”.";
    return { ok: false, error: message, fieldErrors: { grow_smart_no: message } };
  }
  if (error.code === "23505" && error.message.includes("bills_attachment_key")) {
    return { ok: false, error: "This attachment is already linked to another bill. Attach the file again." };
  }
  switch (error.code) {
    case "P0001":
      return { ok: false, error: error.message };
    case "42501":
      return { ok: false, error: error.message.startsWith("Only") || error.message.startsWith("Bill") ? error.message : "You don't have permission to do this." };
    case "23503":
      return { ok: false, error: "A selected option no longer exists. Reload the page and try again." };
    case "23514":
      return { ok: false, error: "Some values are not valid. Please check the form." };
    default:
      console.error("[inward]", error);
      return { ok: false, error: "Could not save the bill. Please try again." };
  }
}

/** Removes an attachment no bill uses any more (best effort; RLS decides). */
async function removeAttachment(supabase: Supabase, attachmentId: string) {
  const { data } = await supabase.from("attachments").select("storage_path").eq("id", attachmentId).maybeSingle();
  const { error } = await supabase.from("attachments").delete().eq("id", attachmentId);
  if (!error && data) await supabase.storage.from(ATTACHMENT_BUCKET).remove([data.storage_path]);
}

// ---------------------------------------------------------------------------

export async function createBill(values: unknown, attachmentId: string | null): Promise<BillActionResult> {
  const user = await getCurrentUser();
  if (attachmentId !== null && !idSchema.safeParse(attachmentId).success) return { ok: false, error: "Invalid attachment." };

  const supabase = await createClient();
  const billTypes = await loadBillTypes(supabase);
  const parsed = makeBillSchema({ billTypes, role: user.role, isNew: true }).safeParse(values);
  if (!parsed.success) return invalid(parsed.error);

  const { inward_at, ...row } = parsed.data;
  const { data, error } = await supabase
    .from("bills")
    // inward_no is always assigned by the assign_inward_no trigger.
    .insert({ ...row, ...(inward_at ? { inward_at } : {}), attachment_id: attachmentId, inward_no: "" })
    .select("id, inward_no")
    .single();
  if (error) return dbFailure(error);

  refresh();
  return { ok: true, id: data.id, inwardNo: data.inward_no, message: `Bill saved as ${data.inward_no}.` };
}

export async function updateBill(id: string, values: unknown, attachment: AttachmentChange): Promise<BillActionResult> {
  const user = await getCurrentUser();
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Invalid bill." };
  if (attachment.mode === "set" && !idSchema.safeParse(attachment.id).success) return { ok: false, error: "Invalid attachment." };

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("v_bill_register")
    .select("id, inward_no, inward_date, status, bill_type_id, is_attendance, attachment_id")
    .eq("id", id)
    .maybeSingle();
  if (!existing?.id) return { ok: false, error: "This bill no longer exists." };
  if (isLockedFor(user.role, existing.status as BillStatus)) {
    return { ok: false, error: `Bill ${existing.inward_no} is ${existing.status === "settled" ? "settled" : "approved"} and can only be changed by an admin.` };
  }

  const billTypes = await loadBillTypes(supabase);
  const parsed = makeBillSchema({
    billTypes,
    role: user.role,
    isNew: false,
    currentBillTypeId: existing.bill_type_id,
    existingInwardDate: existing.inward_date ?? undefined,
  }).safeParse(values);
  if (!parsed.success) return invalid(parsed.error);

  const nextIsAttendance = billTypes.get(parsed.data.bill_type_id)?.is_attendance ?? false;
  if (Boolean(existing.is_attendance) !== nextIsAttendance) {
    const message = existing.is_attendance
      ? "An attendance sheet bill cannot be changed to another bill type."
      : "Monthly attendance sheets are inwarded from the Labor Attendance page.";
    return { ok: false, error: message, fieldErrors: { bill_type_id: message } };
  }

  // inward_at is fixed once saved (database trigger); never sent on update.
  const { inward_at: _ignored, ...row } = parsed.data;
  void _ignored;
  const attachmentPatch =
    attachment.mode === "set" ? { attachment_id: attachment.id } : attachment.mode === "remove" ? { attachment_id: null } : {};

  const { data, error } = await supabase
    .from("bills")
    .update({ ...row, ...attachmentPatch })
    .eq("id", id)
    .select("id, inward_no");
  if (error) return dbFailure(error);
  if (!data?.length) return { ok: false, error: "You don't have permission to change this bill." };

  const previous = existing.attachment_id;
  if (previous && attachment.mode !== "keep" && (attachment.mode === "remove" || attachment.id !== previous)) {
    await removeAttachment(supabase, previous);
  }

  refresh();
  return { ok: true, id, inwardNo: data[0].inward_no, message: `${data[0].inward_no} updated.` };
}

export async function deleteBill(id: string): Promise<BillActionResult> {
  await getCurrentUser();
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Invalid bill." };

  const supabase = await createClient();
  const { data: existing } = await supabase.from("bills").select("inward_no, status, attachment_id").eq("id", id).maybeSingle();
  if (!existing) return { ok: false, error: "This bill no longer exists." };
  if (existing.status === "settled") return { ok: false, error: "Settled bills cannot be deleted." };

  const { data, error } = await supabase.from("bills").delete().eq("id", id).select("id");
  if (error) return dbFailure(error);
  if (!data?.length) {
    return { ok: false, error: "Only an admin can delete a bill once it is approved for payment." };
  }
  if (existing.attachment_id) await removeAttachment(supabase, existing.attachment_id);

  return { ok: true, id, inwardNo: existing.inward_no, message: `${existing.inward_no} deleted.` };
}

const QUICK_STATUSES = ["inwarded", "matched_grow_smart", "approved_for_payment"] as const;

/**
 * Register row action: move a bill between Inwarded / Matched / Approved.
 * Settling needs a date and payment reference, so it is done on the bill
 * page (or in the Credit Ledger). The database enforces who may do what.
 */
export async function setBillStatus(id: string, status: string): Promise<BillActionResult> {
  const user = await getCurrentUser();
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Invalid bill." };
  if (!(QUICK_STATUSES as readonly string[]).includes(status)) return { ok: false, error: "Use the bill page to settle a bill." };
  if (status === "approved_for_payment" && user.role !== "admin") return { ok: false, error: "Only an admin can approve or settle bills." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bills")
    .update({ status: status as BillStatus })
    .eq("id", id)
    .select("id, inward_no");
  if (error) return dbFailure(error);
  if (!data?.length) return { ok: false, error: "This bill no longer exists." };

  refresh();
  const label = { inwarded: "Inwarded", matched_grow_smart: "Matched in Grow Smart", approved_for_payment: "Approved for Payment" }[
    status as (typeof QUICK_STATUSES)[number]
  ];
  return { ok: true, id, inwardNo: data[0].inward_no, message: `${data[0].inward_no} marked as ${label}.` };
}
