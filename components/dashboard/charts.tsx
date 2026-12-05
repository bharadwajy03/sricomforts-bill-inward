import Link from "next/link";
import { BILL_STATUS_LABELS, STATUS_ORDER, type BillStatus } from "@/lib/bills/schema";
import type { DashboardSummary } from "@/lib/dashboard/period";
import { formatINR, formatNumber } from "@/lib/format";

/*
 * Dashboard figures as plain HTML (server-rendered, no chart library):
 *  - Spending by bill type: ranked horizontal bars, one hue (brand blue
 *    #0a7dc2 — passes 3:1 against the white card), largest first, value at
 *    the bar tip, hover/focus tooltip with count and share.
 *  - Workflow stages: ordered stages → one blue ramp light → dark, as a thin
 *    segmented bar above a list that carries every name and figure.
 */

const BAR_COLOR = "#0a7dc2";
const MAX_TYPES = 10;

/** Inwarded → Settled: one hue, lightness steps monotonically darker. */
export const STAGE_COLORS: Record<BillStatus, string> = {
  inwarded: "#b9dcf2",
  matched_grow_smart: "#6bb4e3",
  approved_for_payment: "#1f86c9",
  settled: "#0b4f80",
};

const pct = (part: number, whole: number) => (whole > 0 ? (100 * part) / whole : 0);
const share = (part: number, whole: number) => {
  const p = pct(part, whole);
  return p > 0 && p < 1 ? "<1%" : `${formatNumber(p, 0)}%`;
};

type TypeRow = DashboardSummary["by_type"][number];

export function BillTypeBars({ rows, total, hrefFor }: { rows: TypeRow[]; total: number; hrefFor: (billTypeId: string) => string }) {
  if (rows.length === 0) return <Empty />;

  // Past ten types the tail folds into "Other" (one row, no link).
  // (A single leftover type is shown as itself.)
  const cut = rows.length > MAX_TYPES + 1 ? MAX_TYPES : rows.length;
  const shown = rows.slice(0, cut);
  const rest = rows.slice(cut);
  const items = [
    ...shown.map((r) => ({ key: r.bill_type_id, name: r.bill_type_name, sub: r.category_name, count: r.bill_count, amount: Number(r.total_amount), href: hrefFor(r.bill_type_id) })),
    ...(rest.length
      ? [
          {
            key: "other",
            name: `Other (${rest.length} types)`,
            sub: "",
            count: rest.reduce((s, r) => s + r.bill_count, 0),
            amount: rest.reduce((s, r) => s + Number(r.total_amount), 0),
            href: null,
          },
        ]
      : []),
  ];
  const max = Math.max(...items.map((i) => i.amount), 1);

  return (
    <ol className="space-y-1" aria-label="Spending by bill type, largest first" data-testid="bill-type-bars">
      {items.map((item) => {
        const tip = `${item.name}: ${formatNumber(item.count)} ${item.count === 1 ? "bill" : "bills"} · ${formatINR(item.amount)} · ${share(item.amount, total)} of the period`;
        const label = (
          <>
            <span className="block truncate text-sm">{item.name}</span>
            {item.sub && <span className="block truncate text-xs text-muted-foreground">{item.sub}</span>}
          </>
        );
        return (
          <li key={item.key} className="group relative">
            <div className="flex items-center gap-3 rounded-md px-1 py-1 group-focus-within:bg-accent/50 group-hover:bg-accent/50">
              <div className="w-36 shrink-0 sm:w-44">
                {item.href ? (
                  <Link href={item.href} className="block outline-none hover:underline" aria-label={tip}>
                    {label}
                  </Link>
                ) : (
                  <div aria-label={tip}>{label}</div>
                )}
              </div>
              <div className="flex min-w-0 flex-1 items-center gap-2" aria-hidden>
                <div
                  className="h-3 min-w-0.5 shrink-0 rounded-r-[4px]"
                  style={{ width: `calc((100% - 7.5rem) * ${item.amount / max})`, background: BAR_COLOR }}
                />
                <span className="text-sm font-medium whitespace-nowrap tabular-nums">{formatINR(item.amount)}</span>
              </div>
            </div>
            <div
              role="presentation"
              className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 rounded-md border bg-popover px-2.5 py-1.5 text-xs whitespace-nowrap text-popover-foreground shadow-md group-focus-within:block group-hover:block"
            >
              <span className="font-medium">{item.name}</span>
              <span className="text-muted-foreground">
                {" "}
                · {formatNumber(item.count)} {item.count === 1 ? "bill" : "bills"} · {share(item.amount, total)} of the period
              </span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function StageBreakdown({
  byStatus,
  hrefFor,
}: {
  byStatus: DashboardSummary["by_status"];
  hrefFor: (status: BillStatus) => string;
}) {
  const stages = STATUS_ORDER.map((status) => ({
    status,
    count: byStatus[status]?.bill_count ?? 0,
    amount: Number(byStatus[status]?.total_amount ?? 0),
  }));
  const totalCount = stages.reduce((s, x) => s + x.count, 0);
  if (totalCount === 0) return <Empty />;

  return (
    <div className="space-y-3">
      {/* Thin segmented bar: share of bills per stage. Parts at zero draw nothing; 2px white gaps separate the rest. */}
      <div
        className="flex h-2 gap-0.5 overflow-hidden rounded-full"
        role="img"
        aria-label={stages.map((x) => `${BILL_STATUS_LABELS[x.status]} ${formatNumber(x.count)}`).join(", ")}
      >
        {stages
          .filter((x) => x.count > 0)
          .map((x) => (
            <div
              key={x.status}
              title={`${BILL_STATUS_LABELS[x.status]}: ${formatNumber(x.count)} ${x.count === 1 ? "bill" : "bills"} (${share(x.count, totalCount)})`}
              style={{ flexGrow: x.count, flexBasis: 0, background: STAGE_COLORS[x.status] }}
            />
          ))}
      </div>
      <ul className="divide-y" data-testid="stage-list">
        {stages.map((x) => (
          <li key={x.status}>
            <Link href={hrefFor(x.status)} className="flex items-center gap-2.5 rounded-md px-1 py-2 text-sm hover:bg-accent/50">
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: STAGE_COLORS[x.status] }} aria-hidden />
              <span className="mr-auto">{BILL_STATUS_LABELS[x.status]}</span>
              <span className="w-14 text-right text-muted-foreground tabular-nums">{formatNumber(x.count)}</span>
              <span className="w-28 text-right font-medium tabular-nums">{formatINR(x.amount)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Empty() {
  return <p className="py-8 text-center text-sm text-muted-foreground">No bills in this period.</p>;
}
