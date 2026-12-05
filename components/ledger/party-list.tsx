"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, formatINR, formatNumber } from "@/lib/format";
import { daysBetween } from "@/lib/ledger/days";
import type { LedgerParty } from "@/lib/ledger/schema";
import { cn } from "@/lib/utils";
import type { LedgerRow } from "./types";

const TABS = [
  { kind: "contractor", label: "Contractors", param: "contractors" },
  { kind: "driver", label: "Drivers", param: "drivers" },
] as const;

type Props = { rows: LedgerRow[]; kind: LedgerParty["kind"]; selected: LedgerParty | null; today: string };

/** Contractors / drivers with their billed, paid and outstanding totals. */
export function PartyList({ rows, kind, selected, today }: Props) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const needle = search.trim().toLowerCase();
  const visible = rows.filter((r) => r.party_kind === kind && (!needle || `${r.party_name} ${r.phone ?? ""}`.toLowerCase().includes(needle)));
  const href = (r: LedgerRow) => `/ledger?party=${r.party_kind}:${r.party_id}`;

  return (
    <section className="rounded-xl border bg-card" aria-label="Contractors and drivers">
      <div className="flex flex-wrap items-center gap-2 border-b p-3">
        <nav className="flex rounded-lg bg-muted p-0.5" aria-label="Party type">
          {TABS.map((t) => {
            const dues = rows.filter((r) => r.party_kind === t.kind && Number(r.outstanding) > 0).length;
            return (
              <Link
                key={t.kind}
                href={`/ledger?tab=${t.param}`}
                scroll={false}
                aria-current={t.kind === kind ? "page" : undefined}
                className={cn(
                  "rounded-md px-3 py-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground",
                  t.kind === kind && "bg-background text-foreground shadow-sm",
                )}
              >
                {t.label}
                {dues > 0 && <span className="ml-1.5 text-xs tabular-nums text-muted-foreground">{dues}</span>}
              </Link>
            );
          })}
        </nav>
        <div className="relative ml-auto w-full sm:w-48">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Find a ${kind}…`}
            aria-label={`Find a ${kind}`}
            className="h-8 pl-8"
          />
        </div>
      </div>

      {visible.length === 0 ? (
        <p className="px-4 py-10 text-center text-sm text-muted-foreground">
          {needle ? "No match." : kind === "contractor" ? "No contractors yet. Add them in Master Data." : "No drivers yet. Add them in Master Data."}
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{kind === "contractor" ? "Contractor" : "Driver"}</TableHead>
              <TableHead className="text-right">Billed</TableHead>
              <TableHead className="hidden text-right 2xl:table-cell">Paid</TableHead>
              <TableHead className="text-right">Outstanding</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map((r) => {
              const active = selected?.kind === r.party_kind && selected.id === r.party_id;
              const age = r.oldest_unpaid_bill_date ? daysBetween(r.oldest_unpaid_bill_date, today) : null;
              const overdue = age !== null && r.credit_terms_days != null && age > r.credit_terms_days;
              return (
                <TableRow
                  key={r.party_id}
                  data-state={active ? "selected" : undefined}
                  className="cursor-pointer"
                  onClick={() => router.push(href(r), { scroll: false })}
                >
                  <TableCell className="max-w-52 align-top">
                    <Link
                      href={href(r)}
                      scroll={false}
                      className="block truncate font-medium hover:underline"
                      onClick={(e) => e.stopPropagation()}
                      aria-current={active ? "true" : undefined}
                    >
                      {r.party_name}
                    </Link>
                    <div className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                      {r.unpaid_count ? (
                        <span>
                          {formatNumber(r.unpaid_count)} unpaid · since {formatDate(r.oldest_unpaid_bill_date)}
                        </span>
                      ) : (
                        <span>{r.bill_count ? "All paid" : "No bills yet"}</span>
                      )}
                      {overdue && (
                        <Badge variant="outline" className="border-red-300 bg-red-50 px-1.5 py-0 text-[11px] text-red-700">
                          {formatNumber(age)} days · terms {r.credit_terms_days}
                        </Badge>
                      )}
                      {!r.is_active && <Badge variant="outline" className="px-1.5 py-0 text-[11px]">inactive</Badge>}
                    </div>
                  </TableCell>
                  <TableCell className="text-right align-top text-sm tabular-nums text-muted-foreground">{formatINR(r.total_billed)}</TableCell>
                  <TableCell className="hidden text-right align-top text-sm tabular-nums text-muted-foreground 2xl:table-cell">{formatINR(r.total_paid)}</TableCell>
                  <TableCell
                    className={cn(
                      "text-right align-top font-semibold tabular-nums",
                      Number(r.outstanding) > 0 ? "text-brand-navy" : "text-muted-foreground",
                    )}
                  >
                    {formatINR(r.outstanding)}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </section>
  );
}
