"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCheck, CircleCheck, Eye, MoreHorizontal, Paperclip, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { deleteBill, setBillStatus, type BillActionResult } from "@/app/(portal)/inward/actions";
import type { RegisterRow } from "@/lib/bills/export";
import { BILL_STATUS_LABELS, isLockedFor, type BillStatus } from "@/lib/bills/schema";
import { formatDate, formatDateTime, formatINR } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import { getAttachmentUrl } from "@/lib/uploadAttachment";
import { cn } from "@/lib/utils";

export const STATUS_BADGE: Record<BillStatus, string> = {
  inwarded: "border-slate-300 bg-slate-50 text-slate-700",
  matched_grow_smart: "border-sky-300 bg-sky-50 text-sky-800",
  approved_for_payment: "border-amber-300 bg-amber-50 text-amber-900",
  settled: "border-emerald-300 bg-emerald-50 text-emerald-800",
};

export function StatusBadge({ status }: { status: BillStatus }) {
  return (
    <Badge variant="outline" className={cn("font-medium", STATUS_BADGE[status])}>
      {BILL_STATUS_LABELS[status]}
    </Badge>
  );
}

type Props = { rows: RegisterRow[]; role: "admin" | "clerk" };

/** Register rows with per-row actions (open, attachment, status change, delete). */
export function RegisterTable({ rows, role }: Props) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [pending, startTransition] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<RegisterRow | null>(null);

  function run(row: RegisterRow, action: () => Promise<BillActionResult>, refreshAfter = false) {
    setBusyId(row.id);
    startTransition(async () => {
      try {
        const result = await action();
        if (result.ok) {
          toast.success(result.message);
          if (refreshAfter) router.refresh();
        } else toast.error(result.error);
      } catch {
        toast.error("Could not reach the server. Please try again.");
      } finally {
        setBusyId(null);
      }
    });
  }

  async function openAttachment(path: string) {
    // Open the tab first (pop-up blockers allow it during the click), then point it at the signed link.
    const tab = window.open("about:blank", "_blank");
    try {
      const url = await getAttachmentUrl(supabase, path);
      if (tab) tab.location.href = url;
      else window.location.assign(url);
    } catch (e) {
      tab?.close();
      toast.error(e instanceof Error ? e.message : "The attachment could not be opened.");
    }
  }

  return (
    <>
      <div className="overflow-x-auto rounded-xl border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Inward No.</TableHead>
              <TableHead>Bill type</TableHead>
              <TableHead className="hidden md:table-cell">Site / office</TableHead>
              <TableHead>Party</TableHead>
              <TableHead className="hidden 2xl:table-cell">Grow Smart No.</TableHead>
              <TableHead className="hidden 2xl:table-cell">Bill no. / date</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-px">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => {
              const id = r.id!;
              const status = r.status as BillStatus;
              const locked = isLockedFor(role, status);
              const canDelete = status !== "settled" && !locked;
              const busy = pending && busyId === id;
              return (
                <TableRow key={id} data-busy={busy || undefined} className="data-busy:opacity-50">
                  <TableCell className="align-top">
                    <Link href={`/inward/${id}`} className="font-mono text-xs font-semibold text-brand-blue hover:underline">
                      {r.inward_no}
                    </Link>
                    <div className="text-xs text-muted-foreground">{formatDateTime(r.inward_at)}</div>
                    {r.inwarded_by && (
                      <div className="text-xs text-muted-foreground" data-testid="inwarded-by">
                        by {r.inwarded_by}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="max-w-48 align-top">
                    <div className="truncate font-medium">{r.bill_type_name}</div>
                    <div className="truncate text-xs text-muted-foreground">{r.category_name}</div>
                  </TableCell>
                  <TableCell className="hidden max-w-44 truncate align-top md:table-cell">
                    {r.applicable_to === "site" ? r.site_name : <span className="text-muted-foreground">Main Office</span>}
                  </TableCell>
                  <TableCell className="max-w-44 align-top">
                    <div className="truncate">{r.party_name ?? "—"}</div>
                    {/* Narrower screens: the Grow Smart No. sits under the party instead of its own column. */}
                    {r.grow_smart_no && (
                      <div className="truncate font-mono text-xs text-muted-foreground 2xl:hidden">
                        {r.grow_smart_no}
                        {r.is_split && " · split"}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="hidden align-top 2xl:table-cell">
                    {r.grow_smart_no ? <span className="font-mono text-xs">{r.grow_smart_no}</span> : <span className="text-muted-foreground">—</span>}
                    {r.is_split && (
                      <Badge variant="outline" className="ml-1.5">
                        split
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="hidden align-top text-xs 2xl:table-cell">
                    <div>{r.bill_no ?? "—"}</div>
                    <div className="text-muted-foreground">{formatDate(r.bill_date)}</div>
                  </TableCell>
                  <TableCell className="text-right align-top font-medium tabular-nums">{formatINR(r.amount ?? 0)}</TableCell>
                  <TableCell className="align-top">
                    <StatusBadge status={status} />
                  </TableCell>
                  <TableCell className="align-top whitespace-nowrap">
                    <div className="flex items-center justify-end gap-0.5">
                      {r.attachment_path && (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`View attachment of ${r.inward_no}`}
                          title="View attachment"
                          onClick={() => openAttachment(r.attachment_path!)}
                        >
                          <Paperclip />
                        </Button>
                      )}
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${r.inward_no}`} disabled={busy}>
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-56">
                          <DropdownMenuItem asChild>
                            <Link href={`/inward/${id}`}>
                              {locked ? <Eye /> : <Pencil />} {locked ? "View bill" : "Open / edit"}
                            </Link>
                          </DropdownMenuItem>
                          {!locked && status === "inwarded" && (
                            <DropdownMenuItem
                              disabled={!r.grow_smart_no}
                              onSelect={() => run(r, () => setBillStatus(id, "matched_grow_smart"))}
                            >
                              <CheckCheck /> {r.grow_smart_no ? "Mark as matched in Grow Smart" : "Matching needs a Grow Smart No."}
                            </DropdownMenuItem>
                          )}
                          {!locked && status === "matched_grow_smart" && (
                            <DropdownMenuItem onSelect={() => run(r, () => setBillStatus(id, "inwarded"))}>
                              <RotateCcw /> Back to Inwarded
                            </DropdownMenuItem>
                          )}
                          {role === "admin" && (status === "inwarded" || status === "matched_grow_smart") && (
                            <DropdownMenuItem onSelect={() => run(r, () => setBillStatus(id, "approved_for_payment"))}>
                              <CircleCheck /> Approve for payment
                            </DropdownMenuItem>
                          )}
                          {role === "admin" && status === "approved_for_payment" && (
                            <DropdownMenuItem onSelect={() => run(r, () => setBillStatus(id, "matched_grow_smart"))}>
                              <RotateCcw /> Withdraw approval
                            </DropdownMenuItem>
                          )}
                          {canDelete && (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem variant="destructive" onSelect={() => setToDelete(r)}>
                                <Trash2 /> Delete bill
                              </DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <AlertDialog open={toDelete !== null} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {toDelete?.inward_no}?</AlertDialogTitle>
            <AlertDialogDescription>
              {toDelete?.bill_type_name} · {formatINR(toDelete?.amount ?? 0)}. The bill and its attachment are removed permanently. The
              inward number is not reused.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep bill</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => toDelete && run(toDelete, () => deleteBill(toDelete.id!), true)}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
