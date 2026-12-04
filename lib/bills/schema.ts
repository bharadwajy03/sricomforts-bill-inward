import { z } from "zod";
import type { Database } from "@/lib/database.types";
import { parseDDMMYYYY, todayISO } from "@/lib/format";

type Enums = Database["public"]["Enums"];
export type BillStatus = Enums["bill_status"];
export type SettlementMode = Enums["settlement_mode"];
export type PartyKind = Enums["party_kind"];

export const BILL_STATUS_LABELS: Record<BillStatus, string> = {
  inwarded: "Inwarded",
  matched_grow_smart: "Matched in Grow Smart",
  approved_for_payment: "Approved for Payment",
  settled: "Settled / Paid",
};

export const STATUS_ORDER: BillStatus[] = ["inwarded", "matched_grow_smart", "approved_for_payment", "settled"];

/** Statuses a role may set (mirrors enforce_bill_workflow in the database). */
export function statusesFor(role: "admin" | "clerk"): BillStatus[] {
  return role === "admin" ? STATUS_ORDER : ["inwarded", "matched_grow_smart"];
}

/** Clerks cannot change bills that are approved or settled. */
export function isLockedFor(role: "admin" | "clerk", status: BillStatus) {
  return role !== "admin" && (status === "approved_for_payment" || status === "settled");
}

const SETTLEMENT_MODES = ["credit_pay_later", "engineer_reimbursement", "office_cash_upi", "monthly_settlement"] as const;

/** What the form needs to know about a bill type to apply its rules. */
export type BillTypeRule = {
  id: string;
  name: string;
  requires_site: boolean;
  grow_smart_requirement: "optional" | "mandatory";
  party_kind: PartyKind;
  is_attendance: boolean;
  is_active: boolean;
};

export const PARTY_FIELD_LABEL: Record<PartyKind, string> = {
  staff: "Engineer / staff who submitted",
  contractor: "Contractor / vendor",
  driver: "Driver",
  utility: "Utility provider / vendor name",
  none: "Submitted by",
};

/** Raw form values: strings and booleans only. */
export const billFormFields = z.object({
  bill_type_id: z.string(),
  applicable_to: z.string(),
  site_id: z.string(),
  party_id: z.string(),
  party_name: z.string(),
  grow_smart_no: z.string(),
  is_split: z.boolean(),
  bill_no: z.string(),
  bill_date: z.string(),
  amount: z.string(),
  settlement_mode: z.string(),
  status: z.string(),
  settled_on: z.string(),
  payment_reference: z.string(),
  remarks: z.string(),
  /** Empty = "now" (set by the server). DD/MM/YYYY. New bills only. */
  inward_date: z.string(),
  /** HH:MM, 24-hour, India time. */
  inward_time: z.string(),
});

export type BillFormValues = z.infer<typeof billFormFields>;

export const normalizeGrowSmart = (v: string) => v.trim().toUpperCase().replace(/\s+/g, "");

/** "1,25,400.50" / "₹ 1250" → number, or NaN. */
export function parseAmount(v: string): number {
  const cleaned = v.replace(/[₹,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return Number.NaN;
  return Number(cleaned);
}

const TIME_PATTERN = /^([01]?\d|2[0-3]):([0-5]\d)$/;
const DAY_MS = 24 * 60 * 60 * 1000;

/** IST date + time → ISO timestamp with +05:30 offset. */
export function istTimestamp(isoDate: string, time: string) {
  const [, h, m] = TIME_PATTERN.exec(time)!;
  return `${isoDate}T${h.padStart(2, "0")}:${m}:00+05:30`;
}

type Context = {
  billTypes: Map<string, BillTypeRule>;
  role: "admin" | "clerk";
  /** Editing: the bill type already on the bill may be inactive. */
  currentBillTypeId?: string | null;
  isNew: boolean;
  /** Editing: the bill's own inward date (yyyy-mm-dd, India time). */
  existingInwardDate?: string;
  now?: Date;
};

/**
 * Full bill validation, shared by the browser form and the server action.
 * The database (validate_bill / enforce_bill_workflow triggers) applies the
 * same rules again; these give instant, field-level messages.
 */
export function makeBillSchema(ctx: Context) {
  return billFormFields
    .superRefine((v, issue) => {
      const add = (path: keyof BillFormValues, message: string) => issue.addIssue({ code: "custom", path: [path], message });
      const now = ctx.now ?? new Date();

      // Bill type
      const type = ctx.billTypes.get(v.bill_type_id);
      if (!type) {
        add("bill_type_id", "Choose the bill type.");
        return;
      }
      if (!type.is_active && type.id !== ctx.currentBillTypeId) add("bill_type_id", `"${type.name}" is deactivated.`);
      if (type.is_attendance && ctx.isNew) {
        add("bill_type_id", "Monthly attendance sheets are inwarded from the Labor Attendance page.");
      }

      // Office / site
      if (v.applicable_to !== "office" && v.applicable_to !== "site") add("applicable_to", "Choose Main Office or a site.");
      if (type.requires_site && v.applicable_to !== "site") add("applicable_to", `"${type.name}" bills must be linked to a site.`);
      if (v.applicable_to === "site" && !v.site_id) add("site_id", "Choose the site / project.");

      // Party
      if (type.party_kind === "utility") {
        const name = v.party_name.trim();
        if (!name) add("party_name", "Enter the utility provider / vendor name.");
        else if (name.length > 120) add("party_name", "At most 120 characters.");
      } else if (type.party_kind !== "none" && !v.party_id) {
        const what = { staff: "engineer / staff member", contractor: "contractor", driver: "driver" }[type.party_kind];
        add("party_id", `Choose the ${what}.`);
      }

      // Grow Smart
      const gs = normalizeGrowSmart(v.grow_smart_no);
      if (type.grow_smart_requirement === "mandatory" && !gs) {
        add("grow_smart_no", `A Grow Smart Unique Number is mandatory for "${type.name}" bills.`);
      }
      if (gs.length > 40) add("grow_smart_no", "At most 40 characters.");
      if (gs && !/^[A-Z0-9][A-Z0-9/_.-]*$/.test(gs)) add("grow_smart_no", "Use letters, digits and - / _ . only.");

      // Bill details
      if (v.bill_no.trim().length > 60) add("bill_no", "At most 60 characters.");

      const billDate = parseDDMMYYYY(v.bill_date);
      let inwardDate = ctx.isNew ? todayISO(now) : (ctx.existingInwardDate ?? todayISO(now));
      if (ctx.isNew && (v.inward_date.trim() || v.inward_time.trim())) {
        const d = parseDDMMYYYY(v.inward_date);
        const timeOk = TIME_PATTERN.test(v.inward_time.trim());
        if (!d) add("inward_date", "Enter the inward date as DD/MM/YYYY.");
        if (!timeOk) add("inward_time", "Enter the time as HH:MM (24-hour).");
        if (d && timeOk) {
          inwardDate = d;
          const at = new Date(istTimestamp(d, v.inward_time.trim())).getTime();
          if (at > now.getTime() + 5 * 60 * 1000) add("inward_date", "Inward date and time cannot be in the future.");
          else if (ctx.role !== "admin" && at < now.getTime() - 31 * DAY_MS) {
            add("inward_date", "At most 31 days back. Ask an admin to enter older bills.");
          }
        }
      }
      if (!billDate) add("bill_date", "Enter the bill date as DD/MM/YYYY.");
      else if (billDate < "2000-01-01") add("bill_date", "Check the year of the bill date.");
      else if (billDate > inwardDate) add("bill_date", "Bill date cannot be after the inward date.");

      const amount = parseAmount(v.amount);
      if (!v.amount.trim()) add("amount", "Enter the bill amount.");
      else if (!Number.isFinite(amount)) add("amount", "Enter a valid amount, e.g. 1250 or 1250.50.");
      else if (amount <= 0) add("amount", "Amount must be more than ₹0.");
      else if (amount >= 1e10) add("amount", "Amount is too large.");

      if (!(SETTLEMENT_MODES as readonly string[]).includes(v.settlement_mode)) add("settlement_mode", "Choose the payment / settlement mode.");

      // Status
      if (!(statusesFor(ctx.role) as string[]).includes(v.status)) {
        add("status", ctx.role === "admin" ? "Choose a status." : "Only an admin can approve or settle bills.");
      }
      if (v.status === "matched_grow_smart" && !gs) add("grow_smart_no", "Enter the Grow Smart number before marking the bill as matched.");
      if (v.status === "settled") {
        const settled = parseDDMMYYYY(v.settled_on);
        if (!settled) add("settled_on", "Enter the settlement date as DD/MM/YYYY.");
        else if (settled > todayISO(now)) add("settled_on", "Settlement date cannot be in the future.");
        if (!v.payment_reference.trim()) add("payment_reference", "Enter the payment reference (UTR / cheque / cash voucher).");
        else if (v.payment_reference.trim().length > 100) add("payment_reference", "At most 100 characters.");
      }

      if (v.remarks.trim().length > 500) add("remarks", "At most 500 characters.");
    })
    .transform((v) => {
      const type = ctx.billTypes.get(v.bill_type_id)!;
      const partyId = type.party_kind === "staff" || type.party_kind === "contractor" || type.party_kind === "driver" ? v.party_id : null;
      const gs = normalizeGrowSmart(v.grow_smart_no) || null;
      const settled = v.status === "settled";
      const hasInward = ctx.isNew && v.inward_date.trim() !== "";
      return {
        bill_type_id: v.bill_type_id,
        applicable_to: v.applicable_to as "office" | "site",
        site_id: v.applicable_to === "site" ? v.site_id : null,
        staff_id: type.party_kind === "staff" ? partyId : null,
        contractor_id: type.party_kind === "contractor" ? partyId : null,
        driver_id: type.party_kind === "driver" ? partyId : null,
        party_name: type.party_kind === "utility" ? v.party_name.trim() : null,
        grow_smart_no: gs,
        is_split: gs ? v.is_split : false,
        bill_no: v.bill_no.trim() || null,
        bill_date: parseDDMMYYYY(v.bill_date)!,
        amount: parseAmount(v.amount),
        settlement_mode: v.settlement_mode as SettlementMode,
        status: v.status as BillStatus,
        settled_on: settled ? parseDDMMYYYY(v.settled_on) : null,
        payment_reference: settled ? v.payment_reference.trim() : null,
        remarks: v.remarks.trim() || null,
        inward_at: hasInward ? istTimestamp(parseDDMMYYYY(v.inward_date)!, v.inward_time.trim()) : null,
      };
    });
}

export type BillRow = z.output<ReturnType<typeof makeBillSchema>>;

/** ISO yyyy-mm-dd → DD/MM/YYYY for form inputs. */
export function isoToDDMMYYYY(iso: string | null | undefined) {
  if (!iso) return "";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}
