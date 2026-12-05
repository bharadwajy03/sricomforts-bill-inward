import type { Metadata } from "next";
import { Suspense } from "react";
import { PartyDetail } from "@/components/ledger/party-detail";
import { PartyList } from "@/components/ledger/party-list";
import type { LedgerRow, PartyDetailData } from "@/components/ledger/types";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser } from "@/lib/auth/session";
import { formatDate, formatINR, formatNumber, todayISO } from "@/lib/format";
import { daysBetween } from "@/lib/ledger/days";
import { parseLedgerParty, type LedgerParty } from "@/lib/ledger/schema";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Credit Ledger" };

export default function LedgerPage({ searchParams }: PageProps<"/ledger">) {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold text-brand-navy">Credit Ledger</h1>
        <p className="text-sm text-muted-foreground">
          What each contractor and driver has billed, what has been paid, and what is still outstanding.
        </p>
      </div>
      <Suspense fallback={<LedgerSkeleton />}>
        <Ledger searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

type Supabase = Awaited<ReturnType<typeof createClient>>;

async function Ledger({ searchParams }: { searchParams: PageProps<"/ledger">["searchParams"] }) {
  const params = await searchParams;
  const party = parseLedgerParty(params.party);
  const kind: LedgerParty["kind"] = party?.kind ?? (params.tab === "drivers" ? "driver" : "contractor");

  const user = await getCurrentUser();
  const supabase = await createClient();
  const [{ data: ledger, error }, detail] = await Promise.all([
    supabase.from("v_party_ledger").select("*"),
    party ? loadPartyDetail(supabase, party) : Promise.resolve(null),
  ]);
  if (error) throw new Error(`Could not load the ledger: ${error.message}`);

  // Parties with bills, plus active ones without any yet; biggest dues first.
  const rows = (ledger ?? [])
    .filter((r): r is LedgerRow => !!r.party_id && (r.is_active === true || (r.bill_count ?? 0) > 0))
    .sort((a, b) => Number(b.outstanding) - Number(a.outstanding) || (a.party_name ?? "").localeCompare(b.party_name ?? ""));

  const today = todayISO();
  const due = (k: LedgerParty["kind"]) => rows.filter((r) => r.party_kind === k).reduce((s, r) => s + Number(r.outstanding ?? 0), 0);
  const owing = (k: LedgerParty["kind"]) => rows.filter((r) => r.party_kind === k && Number(r.outstanding) > 0).length;
  const oldest = rows
    .map((r) => r.oldest_unpaid_bill_date)
    .filter((d): d is string => !!d)
    .sort()[0];
  const selected = party ? rows.find((r) => r.party_kind === party.kind && r.party_id === party.id) : undefined;

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-3" data-testid="ledger-summary">
        <Stat label="Owed to contractors" value={formatINR(due("contractor"))} hint={`${formatNumber(owing("contractor"))} with dues`} testId="due-contractors" />
        <Stat label="Owed to drivers" value={formatINR(due("driver"))} hint={`${formatNumber(owing("driver"))} with dues`} testId="due-drivers" />
        <Stat
          label="Oldest unpaid bill"
          value={oldest ? formatDate(oldest) : "—"}
          hint={oldest ? `${formatNumber(daysBetween(oldest, today))} days old` : "Nothing outstanding"}
        />
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <PartyList rows={rows} kind={kind} selected={party} today={today} />
        {party && selected && detail ? (
          <PartyDetail key={`${party.kind}:${party.id}`} party={selected} data={detail} role={user.role} today={today} />
        ) : (
          <div className="hidden rounded-xl border border-dashed bg-card px-4 py-16 text-center text-sm text-muted-foreground xl:block">
            {party ? "This contractor or driver was not found." : "Choose a contractor or driver to see their unpaid bills and payment history."}
          </div>
        )}
      </div>
    </>
  );
}

async function loadPartyDetail(supabase: Supabase, party: LedgerParty): Promise<PartyDetailData> {
  const billColumns =
    "id, inward_no, inward_at, bill_date, bill_no, bill_type_name, applicable_to, site_name, grow_smart_no, amount, status, settled_on, payment_reference, settlement_id";
  const [unpaid, settled, settlements] = await Promise.all([
    supabase
      .from("v_bill_register")
      .select(billColumns)
      .eq("party_kind", party.kind)
      .eq("party_id", party.id)
      .neq("status", "settled")
      .order("bill_date")
      .order("inward_no"),
    supabase
      .from("v_bill_register")
      .select(billColumns)
      .eq("party_kind", party.kind)
      .eq("party_id", party.id)
      .eq("status", "settled")
      .order("settled_on", { ascending: false })
      .order("inward_no"),
    supabase
      .from("v_settlements")
      .select("*")
      .eq("party_kind", party.kind)
      .eq("party_id", party.id)
      .order("paid_on", { ascending: false })
      .order("created_at", { ascending: false }),
  ]);
  for (const r of [unpaid, settled, settlements]) if (r.error) throw new Error(`Could not load the party: ${r.error.message}`);

  const userIds = [
    ...new Set((settlements.data ?? []).flatMap((s) => [s.created_by, s.reversed_by]).filter((x): x is string => !!x)),
  ];
  const { data: names } = userIds.length ? await supabase.rpc("user_display_names", { p_ids: userIds }) : { data: [] };

  return {
    unpaid: unpaid.data ?? [],
    settled: settled.data ?? [],
    settlements: settlements.data ?? [],
    names: Object.fromEntries((names ?? []).map((n) => [n.id, n.full_name])),
  };
}

function Stat({ label, value, hint, testId }: { label: string; value: string; hint: string; testId?: string }) {
  return (
    <div className="rounded-xl border bg-card px-4 py-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-xl font-semibold tabular-nums text-brand-navy" data-testid={testId}>
        {value}
      </p>
      <p className="text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}

function LedgerSkeleton() {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Skeleton className="h-20 rounded-xl" />
        <Skeleton className="h-20 rounded-xl" />
        <Skeleton className="h-20 rounded-xl" />
      </div>
      <Skeleton className="h-96 w-full rounded-xl" />
    </div>
  );
}
