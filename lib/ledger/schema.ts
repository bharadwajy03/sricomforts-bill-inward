import { z } from "zod";
import { parseDDMMYYYY, todayISO } from "@/lib/format";

/** A ledger party in the URL: "contractor:<uuid>" or "driver:<uuid>". */
export type LedgerParty = { kind: "contractor" | "driver"; id: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseLedgerParty(value: string | string[] | undefined | null): LedgerParty | null {
  const raw = Array.isArray(value) ? value[0] : value;
  const m = /^(contractor|driver):(.+)$/.exec(raw ?? "");
  if (!m || !UUID.test(m[2])) return null;
  return { kind: m[1] as LedgerParty["kind"], id: m[2].toLowerCase() };
}

export type SettleFormValues = { paid_on: string; payment_reference: string; notes: string };

/** "Mark as settled" — shared by the dialog and the server action. */
export function makeSettleSchema(now = new Date()) {
  return z.object({
    bill_ids: z.array(z.uuid()).min(1, "Select at least one bill to settle.").max(500, "Settle at most 500 bills at a time."),
    paid_on: z
      .string()
      .trim()
      .min(1, "Enter the payment date.")
      .transform((v, ctx) => {
        const iso = parseDDMMYYYY(v);
        if (!iso) {
          ctx.addIssue({ code: "custom", message: "Enter the payment date as DD/MM/YYYY." });
          return z.NEVER;
        }
        if (iso > todayISO(now)) {
          ctx.addIssue({ code: "custom", message: "The payment date cannot be in the future." });
          return z.NEVER;
        }
        return iso;
      }),
    payment_reference: z
      .string()
      .trim()
      .min(1, "Enter the payment reference (UTR, cheque no. or cash voucher).")
      .max(100, "Keep the reference under 100 characters."),
    notes: z
      .string()
      .trim()
      .max(500, "Keep the notes under 500 characters.")
      .transform((v) => v || null),
  });
}
