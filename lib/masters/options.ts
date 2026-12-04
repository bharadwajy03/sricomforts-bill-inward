import type { Database } from "@/lib/database.types";

type Enums = Database["public"]["Enums"];

/** Display labels for database enums (one place, used by every screen). */
export const STAFF_ROLE_LABELS: Record<Enums["staff_role"], string> = {
  site_engineer: "Site Engineer",
  project_engineer: "Project Engineer",
  office_staff: "Office Staff",
};

export const SITE_STATUS_LABELS: Record<Enums["site_status"], string> = {
  active: "Active",
  completed: "Completed",
};

export const PARTY_KIND_LABELS: Record<Enums["party_kind"], string> = {
  staff: "Engineer / Staff",
  contractor: "Contractor / Vendor",
  driver: "Driver",
  utility: "Utility provider (type the name)",
  none: "No party",
};

export const SETTLEMENT_MODE_LABELS: Record<Enums["settlement_mode"], string> = {
  credit_pay_later: "Credit - Pay Later",
  engineer_reimbursement: "Engineer Reimbursement",
  office_cash_upi: "Office Cash/UPI",
  monthly_settlement: "Monthly Settlement",
};

export const DRIVER_SETTLEMENT_LABELS: Record<Enums["driver_settlement_type"], string> = {
  per_trip: "Per trip",
  per_day: "Per day",
  monthly: "Monthly",
};

export const APP_ROLE_LABELS: Record<Enums["app_role"], string> = {
  admin: "Admin",
  clerk: "Inward Clerk",
};

export function optionsFrom<T extends string>(labels: Record<T, string>) {
  return (Object.keys(labels) as T[]).map((value) => ({ value, label: labels[value] }));
}
