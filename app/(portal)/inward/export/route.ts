import type { NextRequest } from "next/server";
import { buildRegisterCsv, buildRegisterXlsx, type RegisterRow } from "@/lib/bills/export";
import { EXPORT_LIMIT, parseRegisterFilters, toSearchArgs } from "@/lib/bills/register";
import { describeFilters, withInwardedBy } from "@/lib/bills/register-server";
import { todayISO } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

/**
 * GET /inward/export?format=xlsx|csv&<register filters>
 * Exports exactly the rows the register shows for the same filters (same
 * search_bills() function), across all pages, as the signed-in user (RLS).
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Response("Please sign in again.", { status: 401 });

  const { data: profile } = await supabase.from("profiles").select("full_name, username, is_active").eq("id", user.id).maybeSingle();
  if (!profile?.is_active) return new Response("This account is deactivated.", { status: 403 });

  const params = request.nextUrl.searchParams;
  const format = params.get("format") === "csv" ? "csv" : "xlsx";
  const filters = parseRegisterFilters(params);

  // Page through the results (the API returns at most 1,000 rows per request).
  const rows: RegisterRow[] = [];
  const batch = 1000;
  for (let offset = 0; offset < EXPORT_LIMIT + 1; offset += batch) {
    const { data, error } = await supabase
      .rpc("search_bills", toSearchArgs(filters))
      .order("inward_at", { ascending: false })
      .order("inward_no", { ascending: false })
      .range(offset, Math.min(offset + batch, EXPORT_LIMIT + 1) - 1);
    if (error) {
      console.error("[export]", error);
      return new Response("The export failed. Please try again.", { status: 500 });
    }
    rows.push(...(data ?? []));
    if (!data || data.length < batch) break;
  }
  const truncated = rows.length > EXPORT_LIMIT;
  if (truncated) rows.length = EXPORT_LIMIT;
  rows.splice(0, rows.length, ...(await withInwardedBy(supabase, rows)));

  const fileBase = `inward-register-${todayISO()}`;
  const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

  if (format === "csv") {
    return new Response(buildRegisterCsv(rows), {
      headers: {
        ...headers,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${fileBase}.csv"`,
      },
    });
  }

  const xlsx = await buildRegisterXlsx(rows, {
    exportedBy: profile.full_name || profile.username,
    filters: await describeFilters(supabase, filters),
    truncated,
  });
  return new Response(new Uint8Array(xlsx), {
    headers: {
      ...headers,
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${fileBase}.xlsx"`,
    },
  });
}
