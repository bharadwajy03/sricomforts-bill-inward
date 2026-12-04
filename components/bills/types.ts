import type { BillFormValues, BillStatus, BillTypeRule, SettlementMode } from "@/lib/bills/schema";
import type { Database } from "@/lib/database.types";

type Tables = Database["public"]["Tables"];

export type FormBillType = BillTypeRule & { category_id: string; default_settlement_mode: SettlementMode | null };

/** Master lists for the inward form (active rows, plus whatever an edited bill already uses). */
export type BillFormMasters = {
  categories: Pick<Tables["bill_categories"]["Row"], "id" | "name" | "sort_order" | "is_active">[];
  billTypes: FormBillType[];
  sites: Pick<Tables["sites"]["Row"], "id" | "name" | "client_name" | "status" | "is_active">[];
  staff: Pick<Tables["staff"]["Row"], "id" | "name" | "employee_id" | "role" | "is_active">[];
  contractors: Pick<Tables["contractors"]["Row"], "id" | "name" | "is_active">[];
  drivers: Pick<Tables["drivers"]["Row"], "id" | "name" | "vehicle_number" | "is_active">[];
  /** Utility provider names used before, for suggestions. */
  partyNames: string[];
};

export type ExistingAttachment = {
  id: string;
  path: string;
  mimeType: string;
  sizeKb: number;
  originalName: string | null;
};

export type ExistingBill = {
  id: string;
  inwardNo: string;
  inwardAt: string;
  /** yyyy-mm-dd, India time. */
  inwardDate: string;
  status: BillStatus;
  isAttendance: boolean;
  attachment: ExistingAttachment | null;
  values: BillFormValues;
};
