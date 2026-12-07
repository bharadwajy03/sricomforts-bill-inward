import type { Database } from "@/lib/database.types";

type Tables = Database["public"]["Tables"];

export type CategoryRow = Tables["bill_categories"]["Row"];
export type BillTypeRow = Tables["bill_types"]["Row"];
export type SiteRow = Tables["sites"]["Row"];
export type StaffRow = Tables["staff"]["Row"];
export type ContractorRow = Tables["contractors"]["Row"];
export type DriverRow = Tables["drivers"]["Row"];
export type UserRow = Pick<
  Tables["profiles"]["Row"],
  "id" | "username" | "full_name" | "role" | "is_active" | "created_at" | "must_change_password"
>;

export type MastersData = {
  categories: CategoryRow[];
  billTypes: BillTypeRow[];
  sites: SiteRow[];
  staff: StaffRow[];
  contractors: ContractorRow[];
  drivers: DriverRow[];
  /** null for clerks (they cannot see other users). */
  users: UserRow[] | null;
};

/** null → "" so the value can sit in a text input. */
export const str = (v: string | number | null | undefined) => (v === null || v === undefined ? "" : String(v));
