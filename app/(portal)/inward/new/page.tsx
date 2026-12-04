import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BillForm } from "@/components/bills/bill-form";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser } from "@/lib/auth/session";
import { BILL_STATUS_LABELS, type BillStatus } from "@/lib/bills/schema";
import { loadBillFormMasters } from "@/lib/bills/load";
import { formatDateTime, formatINR } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "New Bill Inward" };

export default function NewBillPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold text-brand-navy">New Bill Inward</h1>
        <p className="text-sm text-muted-foreground">
          Tab moves to the next field · in a dropdown, type to search and press Enter · <kbd className="rounded border px-1 text-xs">Ctrl+S</kbd> saves.
        </p>
      </div>
      <Suspense fallback={<FormSkeleton />}>
        <NewBillForm />
      </Suspense>
      <Suspense fallback={<Skeleton className="h-40 w-full" />}>
        <RecentEntries />
      </Suspense>
    </div>
  );
}

async function NewBillForm() {
  const user = await getCurrentUser();
  const supabase = await createClient();
  const masters = await loadBillFormMasters(supabase);
  return <BillForm role={user.role} masters={masters} />;
}

/** The signed-in user's last entries, so a just-saved bill is one click away. */
async function RecentEntries() {
  const user = await getCurrentUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("v_bill_register")
    .select("id, inward_no, inward_at, bill_type_name, site_name, party_name, amount, status")
    .eq("created_by", user.id)
    .order("created_at", { ascending: false })
    .limit(8);
  if (error) throw new Error(`Could not load your recent entries: ${error.message}`);
  if (!data?.length) return null;

  return (
    <section className="rounded-xl border bg-card" aria-labelledby="recent-heading">
      <h2 id="recent-heading" className="border-b px-4 py-2.5 text-sm font-semibold text-brand-navy">
        Your recent entries
      </h2>
      <ul className="divide-y" data-testid="recent-entries">
        {data.map((b) => (
          <li key={b.id}>
            <Link href={`/inward/${b.id}`} className="grid grid-cols-[auto_1fr_auto] items-center gap-x-4 gap-y-0.5 px-4 py-2 text-sm hover:bg-muted/50 sm:grid-cols-[9rem_1fr_auto_10rem]">
              <span className="font-mono text-xs font-medium">{b.inward_no}</span>
              <span className="min-w-0 truncate">
                {b.bill_type_name}
                <span className="text-muted-foreground"> · {[b.site_name ?? "Main Office", b.party_name].filter(Boolean).join(" · ")}</span>
              </span>
              <span className="text-right font-medium tabular-nums">{formatINR(b.amount ?? 0)}</span>
              <span className="col-span-3 flex items-center gap-2 text-xs text-muted-foreground sm:col-span-1 sm:justify-end">
                {formatDateTime(b.inward_at)}
                <Badge variant="outline">{BILL_STATUS_LABELS[b.status as BillStatus]}</Badge>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function FormSkeleton() {
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <Skeleton className="h-[560px] w-full rounded-xl" />
      <Skeleton className="h-72 w-full rounded-xl" />
    </div>
  );
}
