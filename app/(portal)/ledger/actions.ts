"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { formatINR } from "@/lib/format";
import { makeSettleSchema } from "@/lib/ledger/schema";
import { createClient } from "@/lib/supabase/server";

export type LedgerActionResult =
  | { ok: true; message: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

function failure(error: { code?: string; message: string }, fallback: string): LedgerActionResult {
  // P0001 = the database's own plain-language business rule messages.
  if (error.code === "P0001" || error.code === "42501") return { ok: false, error: error.message };
  console.error("[ledger]", error);
  return { ok: false, error: fallback };
}

/** Admin: record one payment covering the selected unpaid bills of one contractor or driver. */
export async function settleBills(values: unknown): Promise<LedgerActionResult> {
  const user = await getCurrentUser();
  if (user.role !== "admin") return { ok: false, error: "Only an admin can settle bills." };

  const parsed = makeSettleSchema().safeParse(values);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      fieldErrors[key] ??= issue.message;
    }
    return { ok: false, error: Object.values(fieldErrors)[0] ?? "Please check the form.", fieldErrors };
  }

  const supabase = await createClient();
  const { bill_ids, paid_on, payment_reference, notes } = parsed.data;
  const { error } = await supabase.rpc("settle_bills", {
    p_bill_ids: bill_ids,
    p_paid_on: paid_on,
    p_reference: payment_reference,
    p_notes: notes ?? undefined,
  });
  if (error) return failure(error, "Could not record the payment. Please try again.");

  const { data: total } = await supabase.from("bills").select("amount").in("id", bill_ids);
  const sum = (total ?? []).reduce((s, b) => s + Number(b.amount), 0);
  refresh();
  return {
    ok: true,
    message: `${bill_ids.length} ${bill_ids.length === 1 ? "bill" : "bills"} settled · ${formatINR(sum)} · ${payment_reference}`,
  };
}

/** Admin: reopen the bills of a payment entered by mistake (the record is kept, marked as undone). */
export async function undoSettlement(id: string): Promise<LedgerActionResult> {
  const user = await getCurrentUser();
  if (user.role !== "admin") return { ok: false, error: "Only an admin can undo a settlement." };
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Invalid settlement." };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("undo_settlement", { p_settlement_id: id });
  if (error) return failure(error, "Could not undo the settlement. Please try again.");
  refresh();
  return {
    ok: true,
    message: `Settlement undone. ${data} ${data === 1 ? "bill is" : "bills are"} back to Approved for Payment.`,
  };
}
