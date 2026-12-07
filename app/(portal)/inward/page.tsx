import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft, ChevronRight, FileSpreadsheet, FileText, Plus } from "lucide-react";
import { RegisterFiltersBar } from "@/components/register/register-filters";
import { RegisterTable } from "@/components/register/register-table";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser } from "@/lib/auth/session";
import { loadBillFormMasters } from "@/lib/bills/load";
import { PAGE_SIZE, hasFilters, parseRegisterFilters, readPage, toQueryString, toSearchArgs } from "@/lib/bills/register";
import { withInwardedBy } from "@/lib/bills/register-server";
import { formatINR, formatNumber } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Inward Register" };

export default function RegisterPage({ searchParams }: PageProps<"/inward">) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="mr-auto">
          <h1 className="text-2xl font-semibold text-brand-navy">Inward Register</h1>
          <p className="text-sm text-muted-foreground">Every inwarded bill. Filters stay in the address bar, so a view can be bookmarked or shared.</p>
        </div>
        <Button asChild>
          <Link href="/inward/new">
            <Plus /> New Bill Inward
          </Link>
        </Button>
      </div>
      <Suspense fallback={<RegisterSkeleton />}>
        <Register searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Register({ searchParams }: { searchParams: PageProps<"/inward">["searchParams"] }) {
  const params = await searchParams;
  const filters = parseRegisterFilters(params);
  const page = readPage(params);
  const user = await getCurrentUser();
  const supabase = await createClient();
  const args = toSearchArgs(filters);

  const offset = (page - 1) * PAGE_SIZE;
  const [masters, list, totals] = await Promise.all([
    loadBillFormMasters(supabase),
    supabase
      .rpc("search_bills", args)
      .order("inward_at", { ascending: false })
      .order("inward_no", { ascending: false })
      .range(offset, offset + PAGE_SIZE - 1),
    supabase.rpc("search_bills_totals", args).single(),
  ]);
  if (list.error) throw new Error(`Could not load the register: ${list.error.message}`);
  if (totals.error) throw new Error(`Could not load the totals: ${totals.error.message}`);

  const rows = await withInwardedBy(supabase, list.data ?? []);
  const count = Number(totals.data.bill_count);
  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const qs = (extra: Record<string, string | number | null>) => toQueryString(filters, extra);

  return (
    <>
      <RegisterFiltersBar filters={filters} masters={masters} />

      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border bg-card px-4 py-3" data-testid="register-summary">
        <Stat label="Bills" value={formatNumber(count)} testId="total-count" />
        <Stat label="Total amount" value={formatINR(totals.data.total_amount)} testId="total-amount" />
        <Stat label="Not yet settled" value={formatINR(totals.data.unsettled_amount)} />
        <div className="ml-auto flex gap-2">
          <ExportLink href={count ? `/inward/export${qs({ format: "xlsx" })}` : null}>
            <FileSpreadsheet /> Excel
          </ExportLink>
          <ExportLink href={count ? `/inward/export${qs({ format: "csv" })}` : null}>
            <FileText /> CSV
          </ExportLink>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-xl border bg-card px-4 py-12 text-center">
          <p className="font-medium">{hasFilters(filters) ? "No bills match these filters." : "No bills have been inwarded yet."}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {hasFilters(filters) ? (
              <Link href="/inward" className="text-brand-blue hover:underline">
                Clear all filters
              </Link>
            ) : (
              <Link href="/inward/new" className="text-brand-blue hover:underline">
                Inward the first bill
              </Link>
            )}
          </p>
        </div>
      ) : (
        <RegisterTable rows={rows} role={user.role} />
      )}

      {count > PAGE_SIZE && (
        <nav aria-label="Pages" className="flex items-center justify-between gap-3 text-sm">
          <p className="text-muted-foreground">
            Showing {formatNumber(offset + 1)}–{formatNumber(offset + rows.length)} of {formatNumber(count)}
          </p>
          <div className="flex items-center gap-2">
            <PageLink href={page > 1 ? `/inward${qs({ page: page - 1 === 1 ? null : page - 1 })}` : null} label="Previous">
              <ChevronLeft /> Previous
            </PageLink>
            <span>
              Page {page} of {pages}
            </span>
            <PageLink href={page < pages ? `/inward${qs({ page: page + 1 })}` : null} label="Next">
              Next <ChevronRight />
            </PageLink>
          </div>
        </nav>
      )}
    </>
  );
}

function Stat({ label, value, testId }: { label: string; value: string; testId?: string }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-lg font-semibold tabular-nums text-brand-navy" data-testid={testId}>
        {value}
      </p>
    </div>
  );
}

function ExportLink({ href, children }: { href: string | null; children: React.ReactNode }) {
  if (!href) {
    return (
      <Button variant="outline" size="sm" disabled title="Nothing to export">
        {children}
      </Button>
    );
  }
  return (
    <Button asChild variant="outline" size="sm">
      <a href={href} download>
        {children}
      </a>
    </Button>
  );
}

function PageLink({ href, label, children }: { href: string | null; label: string; children: React.ReactNode }) {
  if (!href) {
    return (
      <Button variant="outline" size="sm" disabled aria-label={label}>
        {children}
      </Button>
    );
  }
  return (
    <Button asChild variant="outline" size="sm">
      <Link href={href} aria-label={label} scroll={false}>
        {children}
      </Link>
    </Button>
  );
}

function RegisterSkeleton() {
  return (
    <div className="space-y-3">
      <Skeleton className="h-44 w-full rounded-xl" />
      <Skeleton className="h-16 w-full rounded-xl" />
      <Skeleton className="h-96 w-full rounded-xl" />
    </div>
  );
}
