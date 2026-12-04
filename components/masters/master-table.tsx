"use client";

import { Fragment, useMemo, useState, useTransition, type ReactNode } from "react";
import { Pencil, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { ActionResult } from "@/app/(portal)/masters/actions";

export type Column<T> = { header: string; cell: (row: T) => ReactNode; className?: string };

type Row = { id: string; is_active: boolean };

type Props<T extends Row> = {
  /** Used in labels, e.g. "site" → "Search sites", "Add site". */
  noun: string;
  nounPlural: string;
  rows: T[];
  columns: Column<T>[];
  /** Text the search box matches against (case-insensitive). */
  searchText: (row: T) => string;
  /** Short label for the row, used in switch labels and toasts. */
  rowLabel: (row: T) => string;
  onAdd: () => void;
  addLabel?: string;
  onEdit: (row: T) => void;
  onToggleActive: (row: T, active: boolean) => Promise<ActionResult>;
  /** Return a reason to block the active switch for this row. */
  lockedReason?: (row: T) => string | null;
  /** Optional grouping (e.g. bill types by category). Rows must already be sorted by group. */
  groupBy?: (row: T) => string;
  extraActions?: (row: T) => ReactNode;
};

type StatusFilter = "all" | "active" | "inactive";

const STATUS_LABELS: Record<StatusFilter, string> = { all: "All", active: "Active only", inactive: "Inactive only" };

/**
 * Searchable table for a master list with Add, Edit and an Active switch.
 * Deactivated rows stay visible (greyed) so they can be re-activated.
 */
export function MasterTable<T extends Row>({
  noun,
  nounPlural,
  rows,
  columns,
  searchText,
  rowLabel,
  onAdd,
  addLabel,
  onEdit,
  onToggleActive,
  lockedReason,
  groupBy,
  extraActions,
}: Props<T>) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter(
      (row) =>
        (status === "all" || row.is_active === (status === "active")) &&
        (!q || searchText(row).toLowerCase().includes(q)),
    );
  }, [rows, query, status, searchText]);

  const activeCount = rows.filter((r) => r.is_active).length;

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative sm:max-w-xs sm:flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${nounPlural}…`}
            aria-label={`Search ${nounPlural}`}
            className="pl-8"
          />
        </div>
        <Select value={status} onValueChange={(v) => setStatus(v as StatusFilter)}>
          <SelectTrigger className="sm:w-36" aria-label="Filter by status">
            <SelectValue>{STATUS_LABELS[status]}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(STATUS_LABELS) as StatusFilter[]).map((v) => (
              <SelectItem key={v} value={v}>
                {STATUS_LABELS[v]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-sm text-muted-foreground sm:ml-2">
          {activeCount} active · {rows.length - activeCount} inactive
        </p>
        <Button onClick={onAdd} className="sm:ml-auto">
          <Plus /> {addLabel ?? `Add ${noun}`}
        </Button>
      </div>

      <div className="overflow-x-auto rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              {columns.map((c) => (
                <TableHead key={c.header} className={c.className}>
                  {c.header}
                </TableHead>
              ))}
              <TableHead className="w-20">Active</TableHead>
              <TableHead className="w-px text-right">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 && (
              <TableRow>
                <TableCell colSpan={columns.length + 2} className="py-10 text-center text-muted-foreground">
                  {rows.length === 0 ? `No ${nounPlural} yet. Use “${addLabel ?? `Add ${noun}`}” to create one.` : `No ${nounPlural} match your search.`}
                </TableCell>
              </TableRow>
            )}
            {filtered.map((row, i) => {
              const group = groupBy?.(row);
              const newGroup = group !== undefined && (i === 0 || groupBy!(filtered[i - 1]) !== group);
              return (
                <Fragment key={row.id}>
                  {newGroup && (
                    <TableRow className="bg-muted/50 hover:bg-muted/50">
                      <TableCell colSpan={columns.length + 2} className="py-1.5 text-xs font-semibold tracking-wide text-brand-navy uppercase">
                        {group}
                      </TableCell>
                    </TableRow>
                  )}
                  <TableRow data-inactive={!row.is_active || undefined} className="data-inactive:text-muted-foreground">
                    {columns.map((c) => (
                      <TableCell key={c.header} className={c.className}>
                        {c.cell(row)}
                      </TableCell>
                    ))}
                    <TableCell>
                      <ActiveSwitch row={row} label={rowLabel(row)} onToggle={onToggleActive} lockedReason={lockedReason?.(row) ?? null} />
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      {extraActions?.(row)}
                      <Button variant="ghost" size="sm" onClick={() => onEdit(row)} aria-label={`Edit ${rowLabel(row)}`}>
                        <Pencil /> <span className="hidden sm:inline">Edit</span>
                      </Button>
                    </TableCell>
                  </TableRow>
                </Fragment>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

function ActiveSwitch<T extends Row>({
  row,
  label,
  onToggle,
  lockedReason,
}: {
  row: T;
  label: string;
  onToggle: (row: T, active: boolean) => Promise<ActionResult>;
  lockedReason: string | null;
}) {
  const [pending, startTransition] = useTransition();

  const control = (
    <div className="flex items-center gap-2">
      <Switch
        checked={row.is_active}
        disabled={pending || lockedReason !== null}
        aria-label={`${label} active`}
        onCheckedChange={(next) =>
          startTransition(async () => {
            try {
              const result = await onToggle(row, next);
              if (result.ok) toast.success(result.message);
              else toast.error(result.error);
            } catch {
              toast.error("Could not reach the server. Please try again.");
            }
          })
        }
      />
      {!row.is_active && <Badge variant="outline">Inactive</Badge>}
    </div>
  );

  if (!lockedReason) return control;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0}>{control}</span>
      </TooltipTrigger>
      <TooltipContent>{lockedReason}</TooltipContent>
    </Tooltip>
  );
}
