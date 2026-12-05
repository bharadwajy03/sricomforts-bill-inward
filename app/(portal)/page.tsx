import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight } from "lucide-react";
import { BillTypeBars, StageBreakdown } from "@/components/dashboard/charts";
import { SiteSummaryTable } from "@/components/dashboard/site-summary";
import { UnusedFilesNotice } from "@/components/dashboard/unused-files-notice";
import { Skeleton } from "@/components/ui/skeleton";
import { findUnusedAttachments, summarize } from "@/lib/attachments/cleanup";
import { getCurrentUser } from "@/lib/auth/session";
import { toQueryString } from "@/lib/bills/register";
import { PERIODS, resolvePeriod, type DashboardSummary, type Period } from "@/lib/dashboard/period";
import { formatDate, formatINR, formatKB, formatNumber } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export default function DashboardPage({ searchParams }: PageProps<"/">) {
  return (
    <div className="space-y-4">
      <Suspense fallback={<DashboardSkeleton />}>
        <Dashboard searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Dashboard({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  const params = await searchParams;
  // Reading the session first makes this a per-request render, so "today" below is the real date.
  const user = await getCurrentUser();
  const period = resolvePeriod(params.period);
  const supabase = await createClient();
  const [{ data, error }, unused] = await Promise.all([
    supabase.rpc("dashboard_summary", { p_from: period.from ?? undefined, p_to: period.to ?? undefined }),
    // Admins only: files from abandoned entries waiting to be cleaned up.
    user.role === "admin" ? findUnusedAttachments(supabase).then(summarize, () => null) : Promise.resolve(null),
  ]);
  if (error) throw new Error(`Could not load the dashboard: ${error.message}`);
  const s = data as unknown as DashboardSummary;

  /** Inward Register link limited to the dashboard period (plus extra filters). */
  const register = (extra: Record<string, string | null> = {}) => `/inward${toQueryString({ from: period.from, to: period.to, ...extra })}`;
  const dues = Number(s.dues.contractors) + Number(s.dues.drivers);

  return (
    <>
      <div className="flex flex-wrap items-end gap-3">
        <div className="mr-auto">
          <h1 className="text-2xl font-semibold text-brand-navy">Welcome, {user.fullName}</h1>
          <p className="text-sm text-muted-foreground">
            {periodText(period)} · signed in as {user.role === "admin" ? "an admin" : "an inward clerk"}
          </p>
        </div>
        <PeriodPicker current={period} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" data-testid="kpis">
        <Kpi
          label={`Bills inwarded · ${period.label.toLowerCase()}`}
          value={formatINR(s.total_amount)}
          hint={`${formatNumber(s.bill_count)} ${s.bill_count === 1 ? "bill" : "bills"}`}
          href={register()}
          testId="kpi-total"
        />
        <Kpi
          label="Waiting for Grow Smart match"
          value={formatNumber(s.pending_gs.bill_count)}
          hint={`${formatINR(s.pending_gs.total_amount)} · inwarded, not yet matched`}
          href="/inward?status=inwarded"
          testId="kpi-pending-gs"
        />
        <Kpi
          label="Unsettled contractor & driver dues"
          value={formatINR(dues)}
          hint={`Contractors ${formatINR(s.dues.contractors)} · drivers ${formatINR(s.dues.drivers)}`}
          href="/ledger"
          testId="kpi-dues"
        />
        <Kpi
          label="Attachment storage"
          value={s.storage.file_count ? formatKB(s.storage.stored_kb) : "0 KB"}
          hint={
            s.storage.file_count
              ? `${formatNumber(s.storage.file_count)} files · ${formatKB(s.storage.saved_kb)} (${formatNumber(s.storage.saved_pct, 0)}%) saved by compression`
              : "No attachments yet"
          }
          testId="kpi-storage"
        />
      </div>

      {unused && unused.count > 0 && <UnusedFilesNotice count={unused.count} sizeKb={unused.sizeKb} />}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card title="Spending by bill type" subtitle={periodText(period)} action={<CardLink href={register()}>Open in register</CardLink>}>
          <BillTypeBars rows={s.by_type} total={Number(s.total_amount)} hrefFor={(id) => register({ type: id })} />
        </Card>
        <Card
          title="Bills by workflow stage"
          subtitle={`${periodText(period)} · by inward date`}
          footer={
            <p className="text-xs text-muted-foreground">
              All dates: {formatNumber(s.awaiting_approval.bill_count)} matched bills await approval ({formatINR(s.awaiting_approval.total_amount)}),{" "}
              {formatNumber(s.approved_unpaid.bill_count)} approved bills are not yet paid ({formatINR(s.approved_unpaid.total_amount)}).
            </p>
          }
        >
          <StageBreakdown byStatus={s.by_status} hrefFor={(status) => register({ status })} />
        </Card>
      </div>

      <Card title="Site-wise expense summary" subtitle={periodText(period)}>
        <SiteSummaryTable rows={s.by_site} hrefFor={(siteId) => register({ site: siteId ?? "office" })} />
      </Card>
    </>
  );
}

function periodText(p: Period) {
  if (!p.from || !p.to) return "All time";
  return p.from === p.to ? `${p.label}, ${formatDate(p.from)}` : `${p.label}: ${formatDate(p.from)} – ${formatDate(p.to)}`;
}

function PeriodPicker({ current }: { current: Period }) {
  return (
    <nav aria-label="Dashboard period" className="flex flex-wrap gap-0.5 rounded-lg bg-muted p-0.5">
      {PERIODS.map((p) => (
        <Link
          key={p.key}
          href={p.key === "month" ? "/" : `/?period=${p.key}`}
          scroll={false}
          aria-current={p.key === current.key ? "page" : undefined}
          className={cn(
            "rounded-md px-2.5 py-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground",
            p.key === current.key && "bg-background text-foreground shadow-sm",
          )}
        >
          {p.label}
        </Link>
      ))}
    </nav>
  );
}

function Kpi({ label, value, hint, href, testId }: { label: string; value: string; hint: string; href?: string; testId: string }) {
  const body = (
    <>
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-brand-navy" data-testid={testId}>
        {value}
      </p>
      <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>
    </>
  );
  const cls = "block rounded-xl border bg-card px-4 py-3";
  return href ? (
    <Link href={href} className={cn(cls, "transition-colors hover:border-brand-blue/50 hover:bg-accent/40")}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

function Card({
  title,
  subtitle,
  action,
  footer,
  children,
}: {
  title: string;
  subtitle: string;
  action?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border bg-card" aria-label={title}>
      <div className="flex flex-wrap items-start gap-2 border-b px-4 py-3">
        <div className="mr-auto">
          <h2 className="text-sm font-semibold text-brand-navy">{title}</h2>
          <p className="text-xs text-muted-foreground">{subtitle}</p>
        </div>
        {action}
      </div>
      <div className="p-4">{children}</div>
      {footer && <div className="border-t px-4 py-2.5">{footer}</div>}
    </section>
  );
}

function CardLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 text-xs font-medium text-brand-blue hover:underline">
      {children} <ArrowRight className="size-3" />
    </Link>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-12 w-80" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-24 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-80 w-full rounded-xl" />
    </div>
  );
}
