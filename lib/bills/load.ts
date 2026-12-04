import "server-only";

import type { BillFormMasters } from "@/components/bills/types";
import type { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/**
 * Everything the inward form's dropdowns need, in one round of parallel
 * queries. Inactive rows are included so an edited bill can still show what
 * it already uses; the form itself only offers active ones for new choices.
 */
export async function loadBillFormMasters(supabase: Supabase): Promise<BillFormMasters> {
  const [categories, billTypes, sites, staff, contractors, drivers, partyNames] = await Promise.all([
    supabase.from("bill_categories").select("id, name, sort_order, is_active"),
    supabase
      .from("bill_types")
      .select("id, name, category_id, requires_site, grow_smart_requirement, party_kind, default_settlement_mode, is_attendance, is_active"),
    supabase.from("sites").select("id, name, client_name, status, is_active"),
    supabase.from("staff").select("id, name, employee_id, role, is_active"),
    supabase.from("contractors").select("id, name, is_active"),
    supabase.from("drivers").select("id, name, vehicle_number, is_active"),
    supabase
      .from("bills")
      .select("party_name")
      .not("party_name", "is", null)
      .order("created_at", { ascending: false })
      .limit(500),
  ]);

  const failed = [categories, billTypes, sites, staff, contractors, drivers, partyNames].find((r) => r.error);
  if (failed?.error) throw new Error(`Could not load the form data: ${failed.error.message}`);

  const names = new Map<string, string>();
  for (const row of partyNames.data ?? []) {
    const name = row.party_name?.trim();
    if (name && !names.has(name.toLowerCase())) names.set(name.toLowerCase(), name);
  }

  return {
    categories: categories.data ?? [],
    billTypes: billTypes.data ?? [],
    sites: sites.data ?? [],
    staff: staff.data ?? [],
    contractors: contractors.data ?? [],
    drivers: drivers.data ?? [],
    partyNames: [...names.values()].slice(0, 100).sort((a, b) => a.localeCompare(b)),
  };
}
