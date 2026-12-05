import { monthStartISO, todayISO } from "@/lib/format";

export const PERIODS = [
  { key: "today", label: "Today" },
  { key: "7d", label: "Last 7 days" },
  { key: "month", label: "This month" },
  { key: "last-month", label: "Last month" },
  { key: "year", label: "This year" },
  { key: "all", label: "All time" },
] as const;

export type PeriodKey = (typeof PERIODS)[number]["key"];
export type Period = { key: PeriodKey; label: string; from: string | null; to: string | null };

const shift = (iso: string, days: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/** Dashboard period from `?period=` (India dates); "This month" by default. */
export function resolvePeriod(value: string | string[] | undefined, now = new Date()): Period {
  const raw = Array.isArray(value) ? value[0] : value;
  const key: PeriodKey = PERIODS.some((p) => p.key === raw) ? (raw as PeriodKey) : "month";
  const label = PERIODS.find((p) => p.key === key)!.label;
  const today = todayISO(now);
  const monthStart = monthStartISO(now);
  switch (key) {
    case "today":
      return { key, label, from: today, to: today };
    case "7d":
      return { key, label, from: shift(today, -6), to: today };
    case "last-month": {
      const end = shift(monthStart, -1);
      return { key, label, from: `${end.slice(0, 7)}-01`, to: end };
    }
    case "year":
      return { key, label, from: `${today.slice(0, 4)}-01-01`, to: today };
    case "all":
      return { key, label, from: null, to: null };
    default:
      return { key, label, from: monthStart, to: today };
  }
}

type Amount = { bill_count: number; total_amount: number };

/** Shape of public.dashboard_summary(). */
export type DashboardSummary = Amount & {
  by_type: (Amount & { bill_type_id: string; bill_type_name: string; category_name: string })[];
  by_site: (Amount & { site_id: string | null; site_name: string; unsettled_amount: number | null; last_inward_at: string })[];
  by_status: Partial<Record<"inwarded" | "matched_grow_smart" | "approved_for_payment" | "settled", Amount>>;
  pending_gs: Amount;
  awaiting_approval: Amount;
  approved_unpaid: Amount;
  dues: { contractors: number; drivers: number; parties: number };
  storage: { file_count: number; stored_kb: number; original_kb: number; saved_kb: number; saved_pct: number };
};
