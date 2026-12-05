import Link from "next/link";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { DashboardSummary } from "@/lib/dashboard/period";
import { formatDate, formatINR, formatNumber } from "@/lib/format";

type Row = DashboardSummary["by_site"][number];

/** Site-wise expense summary for the period (Main Office included); each row opens the register filtered to it. */
export function SiteSummaryTable({ rows, hrefFor }: { rows: Row[]; hrefFor: (siteId: string | null) => string }) {
  if (rows.length === 0) return <p className="py-8 text-center text-sm text-muted-foreground">No bills in this period.</p>;

  const total = rows.reduce((s, r) => s + Number(r.total_amount), 0);
  const unsettled = rows.reduce((s, r) => s + Number(r.unsettled_amount ?? 0), 0);
  const count = rows.reduce((s, r) => s + r.bill_count, 0);

  return (
    <div className="-mx-4 -my-4 overflow-x-auto">
      <Table data-testid="site-summary">
        <TableHeader>
          <TableRow>
            <TableHead className="pl-4">Site / office</TableHead>
            <TableHead className="text-right">Bills</TableHead>
            <TableHead className="text-right">Total</TableHead>
            <TableHead className="text-right">Not yet settled</TableHead>
            <TableHead className="hidden pr-4 text-right sm:table-cell">Last bill inwarded</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.site_id ?? "office"}>
              <TableCell className="max-w-72 truncate pl-4">
                <Link href={hrefFor(r.site_id)} className={r.site_id ? "font-medium hover:underline" : "text-muted-foreground hover:underline"}>
                  {r.site_name}
                </Link>
              </TableCell>
              <TableCell className="text-right tabular-nums">{formatNumber(r.bill_count)}</TableCell>
              <TableCell className="text-right font-medium tabular-nums">{formatINR(r.total_amount)}</TableCell>
              <TableCell className="text-right tabular-nums text-muted-foreground">{formatINR(r.unsettled_amount ?? 0)}</TableCell>
              <TableCell className="hidden pr-4 text-right text-muted-foreground sm:table-cell">{formatDate(r.last_inward_at)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell className="pl-4 font-semibold">Total</TableCell>
            <TableCell className="text-right font-semibold tabular-nums">{formatNumber(count)}</TableCell>
            <TableCell className="text-right font-semibold tabular-nums">{formatINR(total)}</TableCell>
            <TableCell className="text-right font-semibold tabular-nums">{formatINR(unsettled)}</TableCell>
            <TableCell className="hidden sm:table-cell" />
          </TableRow>
        </TableFooter>
      </Table>
    </div>
  );
}
