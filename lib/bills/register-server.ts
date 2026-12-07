import "server-only";

import { BILL_STATUS_LABELS } from "@/lib/bills/schema";
import { formatDate } from "@/lib/format";
import { SETTLEMENT_MODE_LABELS } from "@/lib/masters/options";
import type { createClient } from "@/lib/supabase/server";
import type { RegisterRow } from "./export";
import type { RegisterFilters } from "./register";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Human-readable description of the active filters (export header). */
export async function describeFilters(supabase: Supabase, f: RegisterFilters): Promise<string[]> {
  const nameOf = async (table: "sites" | "bill_categories" | "bill_types" | "staff" | "contractors" | "drivers", id: string) => {
    const { data } = await supabase.from(table).select("name").eq("id", id).maybeSingle();
    return data?.name ?? "(unknown)";
  };

  const out: string[] = [];
  if (f.from || f.to) out.push(`Inward date ${f.from ? formatDate(f.from) : "…"} to ${f.to ? formatDate(f.to) : "…"}`);
  if (f.site) out.push(`Site: ${f.site === "office" ? "Main Office" : await nameOf("sites", f.site)}`);
  if (f.cat) out.push(`Category: ${await nameOf("bill_categories", f.cat)}`);
  if (f.type) out.push(`Bill type: ${await nameOf("bill_types", f.type)}`);
  if (f.party) {
    if (f.party.startsWith("name:")) out.push(`Party: ${f.party.slice(5)}`);
    else {
      const [kind, id] = f.party.split(":");
      const table = kind === "staff" ? "staff" : kind === "contractor" ? "contractors" : "drivers";
      out.push(`Party: ${await nameOf(table, id)}`);
    }
  }
  if (f.status) out.push(`Status: ${BILL_STATUS_LABELS[f.status]}`);
  if (f.mode) out.push(`Mode: ${SETTLEMENT_MODE_LABELS[f.mode]}`);
  if (f.gs) out.push(`Grow Smart No. contains "${f.gs}"`);
  if (f.q) out.push(`Search "${f.q}"`);
  return out;
}

/**
 * Adds the full name of the user who inwarded each bill (bills.created_by).
 * Uses user_display_names(), since clerks cannot read other profiles.
 */
export async function withInwardedBy(supabase: Supabase, rows: RegisterRow[]): Promise<RegisterRow[]> {
  const ids = [...new Set(rows.map((r) => r.created_by).filter((x): x is string => !!x))];
  if (!ids.length) return rows;
  const { data } = await supabase.rpc("user_display_names", { p_ids: ids });
  const names = new Map((data ?? []).map((n) => [n.id, n.full_name]));
  return rows.map((r) => ({ ...r, inwarded_by: r.created_by ? (names.get(r.created_by) ?? "a former user") : null }));
}
