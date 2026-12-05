import type { Database } from "@/lib/database.types";

type Views = Database["public"]["Views"];

export type LedgerRow = Views["v_party_ledger"]["Row"] & { party_id: string };

export type LedgerBill = Pick<
  Views["v_bill_register"]["Row"],
  | "id"
  | "inward_no"
  | "inward_at"
  | "bill_date"
  | "bill_no"
  | "bill_type_name"
  | "applicable_to"
  | "site_name"
  | "grow_smart_no"
  | "amount"
  | "status"
  | "settled_on"
  | "payment_reference"
  | "settlement_id"
>;

export type SettlementRow = Views["v_settlements"]["Row"];

export type PartyDetailData = {
  unpaid: LedgerBill[];
  settled: LedgerBill[];
  settlements: SettlementRow[];
  /** user id → full name, for "recorded by" / "undone by". */
  names: Record<string, string>;
};
