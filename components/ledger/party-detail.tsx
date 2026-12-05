"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { ExternalLink, Loader2, RotateCcw, Wallet } from "lucide-react";
import { toast } from "sonner";
import { settleBills, undoSettlement } from "@/app/(portal)/ledger/actions";
import { DateInput, normalizeDateText } from "@/components/date-input";
import { StatusBadge } from "@/components/register/register-table";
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
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { isoToDDMMYYYY, type BillStatus } from "@/lib/bills/schema";
import { formatDate, formatDateTime, formatINR, formatNumber } from "@/lib/format";
import { daysBetween } from "@/lib/ledger/days";
import { makeSettleSchema, type SettleFormValues } from "@/lib/ledger/schema";
import type { LedgerBill, LedgerRow, PartyDetailData, SettlementRow } from "./types";

type Props = { party: LedgerRow; data: PartyDetailData; role: "admin" | "clerk"; today: string };

const sum = (bills: LedgerBill[]) => bills.reduce((s, b) => s + Number(b.amount ?? 0), 0);

/** One contractor or driver: unpaid bills (admins settle them here) and payment history. */
export function PartyDetail({ party, data, role, today }: Props) {
  const isAdmin = role === "admin";
  const ref = useRef<HTMLElement>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [settleOpen, setSettleOpen] = useState(false);

  // Bring the panel into view when a party is chosen (stacked layout on smaller screens).
  useEffect(() => {
    const el = ref.current;
    if (el && el.getBoundingClientRect().top > window.innerHeight * 0.6) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  // Bills settled meanwhile drop out of the selection.
  const selected = data.unpaid.filter((b) => picked.has(b.id!));
  const allPicked = data.unpaid.length > 0 && selected.length === data.unpaid.length;

  function toggle(id: string, on: boolean) {
    setPicked((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  const kindLabel = party.party_kind === "contractor" ? "Contractor" : "Driver";

  return (
    <section ref={ref} className="scroll-mt-4 space-y-4" aria-labelledby="party-heading" data-testid="party-detail">
      <div className="rounded-xl border bg-card p-4">
        <div className="flex flex-wrap items-start gap-3">
          <div className="mr-auto min-w-0">
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{kindLabel}</p>
            <h2 id="party-heading" className="truncate text-lg font-semibold text-brand-navy">
              {party.party_name}
            </h2>
            <p className="text-sm text-muted-foreground">
              {[party.phone, party.credit_terms_days != null ? `credit terms ${party.credit_terms_days} days` : null].filter(Boolean).join(" · ") || "—"}
            </p>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href={`/inward?party=${party.party_kind}:${party.party_id}`}>
              <ExternalLink /> All bills in the register
            </Link>
          </Button>
        </div>
        <dl className="mt-3 grid grid-cols-3 gap-3 border-t pt-3">
          <Figure label={`Billed (${formatNumber(party.bill_count)} bills)`} value={formatINR(party.total_billed)} />
          <Figure label="Paid" value={formatINR(party.total_paid)} />
          <Figure label="Outstanding" value={formatINR(party.outstanding)} strong testId="party-outstanding" />
        </dl>
      </div>

      {/* Unpaid bills */}
      <div className="rounded-xl border bg-card">
        <div className="flex flex-wrap items-center gap-2 border-b px-4 py-2.5">
          <h3 className="mr-auto text-sm font-semibold text-brand-navy">Unpaid bills ({formatNumber(data.unpaid.length)})</h3>
          {!isAdmin && data.unpaid.length > 0 && <p className="text-xs text-muted-foreground">Only an admin can record payments.</p>}
        </div>
        {data.unpaid.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">Nothing outstanding. All bills are paid.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                {isAdmin && (
                  <TableHead className="w-10">
                    <Checkbox
                      aria-label="Select all unpaid bills"
                      checked={allPicked ? true : selected.length > 0 ? "indeterminate" : false}
                      onCheckedChange={(v) => setPicked(v === true ? new Set(data.unpaid.map((b) => b.id!)) : new Set())}
                    />
                  </TableHead>
                )}
                <TableHead>Inward No.</TableHead>
                <TableHead>Bill</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.unpaid.map((b) => {
                const id = b.id!;
                const on = picked.has(id);
                const age = b.bill_date ? daysBetween(b.bill_date, today) : 0;
                return (
                  <TableRow
                    key={id}
                    data-state={on ? "selected" : undefined}
                    className={isAdmin ? "cursor-pointer" : undefined}
                    onClick={isAdmin ? () => toggle(id, !on) : undefined}
                  >
                    {isAdmin && (
                      <TableCell className="align-top" onClick={(e) => e.stopPropagation()}>
                        <Checkbox aria-label={`Select ${b.inward_no}`} checked={on} onCheckedChange={(v) => toggle(id, v === true)} />
                      </TableCell>
                    )}
                    <TableCell className="align-top">
                      <Link
                        href={`/inward/${id}`}
                        className="font-mono text-xs font-semibold text-brand-blue hover:underline"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {b.inward_no}
                      </Link>
                      <div className="text-xs text-muted-foreground">
                        {formatDate(b.bill_date)} · {formatNumber(age)} {age === 1 ? "day" : "days"}
                      </div>
                    </TableCell>
                    <TableCell className="max-w-56 align-top">
                      <div className="truncate">{b.bill_no ? `Bill ${b.bill_no}` : b.bill_type_name}</div>
                      <div className="truncate text-xs text-muted-foreground">{b.applicable_to === "site" ? b.site_name : "Main Office"}</div>
                    </TableCell>
                    <TableCell className="align-top">
                      <StatusBadge status={b.status as BillStatus} />
                    </TableCell>
                    <TableCell className="text-right align-top font-medium tabular-nums">{formatINR(b.amount)}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
            {isAdmin && (
              <TableFooter>
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={5}>
                    <div className="flex flex-wrap items-center gap-3">
                      <p className="mr-auto text-sm" data-testid="selected-total">
                        {selected.length ? (
                          <>
                            <span className="font-semibold">{formatNumber(selected.length)}</span> selected ·{" "}
                            <span className="font-semibold tabular-nums">{formatINR(sum(selected))}</span>
                          </>
                        ) : (
                          <span className="text-muted-foreground">Tick the bills this payment covers.</span>
                        )}
                      </p>
                      <Button size="sm" disabled={!selected.length} onClick={() => setSettleOpen(true)}>
                        <Wallet /> Mark as settled
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              </TableFooter>
            )}
          </Table>
        )}
      </div>

      <History data={data} isAdmin={isAdmin} />

      {isAdmin && (
        <SettleDialog
          open={settleOpen}
          onOpenChange={setSettleOpen}
          partyName={party.party_name ?? ""}
          bills={selected}
          today={today}
          onDone={() => setPicked(new Set())}
        />
      )}
    </section>
  );
}

function Figure({ label, value, strong, testId }: { label: string; value: string; strong?: boolean; testId?: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={strong ? "text-lg font-semibold tabular-nums text-brand-navy" : "text-lg tabular-nums"} data-testid={testId}>
        {value}
      </dd>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Mark as settled
// ---------------------------------------------------------------------------

type SettleProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  partyName: string;
  bills: LedgerBill[];
  today: string;
  onDone: () => void;
};

function SettleDialog({ open, onOpenChange, partyName, bills, today, onDone }: SettleProps) {
  const [values, setValues] = useState<SettleFormValues>({ paid_on: isoToDDMMYYYY(today), payment_reference: "", notes: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();
  const [wasOpen, setWasOpen] = useState(open);

  // Fresh form each time the dialog opens.
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setValues({ paid_on: isoToDDMMYYYY(today), payment_reference: "", notes: "" });
      setErrors({});
    }
  }

  const notApproved = bills.filter((b) => b.status !== "approved_for_payment").length;
  const set = (k: keyof SettleFormValues) => (v: string) => {
    setValues((prev) => ({ ...prev, [k]: v }));
    if (errors[k]) setErrors((prev) => ({ ...prev, [k]: "" }));
  };

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const payload = { ...values, paid_on: normalizeDateText(values.paid_on), bill_ids: bills.map((b) => b.id!) };
    const check = makeSettleSchema().safeParse(payload);
    if (!check.success) {
      const next: Record<string, string> = {};
      for (const issue of check.error.issues) next[String(issue.path[0])] ??= issue.message;
      setErrors(next);
      return;
    }
    startTransition(async () => {
      try {
        const result = await settleBills(payload);
        if (result.ok) {
          toast.success(result.message);
          onDone();
          onOpenChange(false);
        } else {
          setErrors(result.fieldErrors ?? {});
          toast.error(result.error);
        }
      } catch {
        toast.error("Could not reach the server. Please try again.");
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !pending && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} noValidate aria-label="Mark as settled">
          <DialogHeader>
            <DialogTitle>Mark as settled</DialogTitle>
            <DialogDescription>
              One payment to <span className="font-medium text-foreground">{partyName}</span> covering{" "}
              {formatNumber(bills.length)} {bills.length === 1 ? "bill" : "bills"}:{" "}
              <span className="font-semibold text-foreground tabular-nums">{formatINR(sum(bills))}</span>
            </DialogDescription>
          </DialogHeader>

          <ul className="my-3 max-h-32 space-y-0.5 overflow-y-auto rounded-md bg-muted/50 px-3 py-2 text-xs">
            {bills.map((b) => (
              <li key={b.id} className="flex justify-between gap-3">
                <span className="font-mono">{b.inward_no}</span>
                <span className="tabular-nums">{formatINR(b.amount)}</span>
              </li>
            ))}
          </ul>
          {notApproved > 0 && (
            <p className="mb-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900" role="note">
              {notApproved === 1 ? "1 of these bills is" : `${notApproved} of these bills are`} not yet approved for payment. Settling marks
              {notApproved === 1 ? " it" : " them"} paid anyway.
            </p>
          )}

          <FieldGroup className="gap-4">
            <Field data-invalid={!!errors.paid_on}>
              <FieldLabel htmlFor="settle-paid-on">Payment date *</FieldLabel>
              <DateInput
                id="settle-paid-on"
                value={values.paid_on}
                onChange={set("paid_on")}
                maxISO={today}
                invalid={!!errors.paid_on}
              />
              {errors.paid_on && <FieldError>{errors.paid_on}</FieldError>}
            </Field>
            <Field data-invalid={!!errors.payment_reference}>
              <FieldLabel htmlFor="settle-reference">Payment reference *</FieldLabel>
              <Input
                id="settle-reference"
                value={values.payment_reference}
                onChange={(e) => set("payment_reference")(e.target.value)}
                placeholder="UTR, cheque no. or cash voucher"
                maxLength={100}
                aria-invalid={!!errors.payment_reference}
                autoFocus
              />
              {errors.payment_reference && <FieldError>{errors.payment_reference}</FieldError>}
            </Field>
            <Field data-invalid={!!errors.notes}>
              <FieldLabel htmlFor="settle-notes">Notes</FieldLabel>
              <Textarea
                id="settle-notes"
                value={values.notes}
                onChange={(e) => set("notes")(e.target.value)}
                rows={2}
                maxLength={500}
                placeholder="Optional"
              />
              {errors.notes && <FieldError>{errors.notes}</FieldError>}
            </Field>
          </FieldGroup>
          {errors.bill_ids && <p className="mt-3 text-sm text-destructive">{errors.bill_ids}</p>}

          <DialogFooter className="mt-5">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? <Loader2 className="animate-spin" /> : <Wallet />} Settle {formatINR(sum(bills))}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Payment history
// ---------------------------------------------------------------------------

type HistoryItem =
  | { type: "settlement"; date: string; at: string; settlement: SettlementRow; bills: LedgerBill[] }
  | { type: "direct"; date: string; at: string; bill: LedgerBill };

function History({ data, isAdmin }: { data: PartyDetailData; isAdmin: boolean }) {
  const [toUndo, setToUndo] = useState<SettlementRow | null>(null);
  const [pending, startTransition] = useTransition();
  const name = (id: string | null) => (id ? (data.names[id] ?? "a former user") : "system");

  const items: HistoryItem[] = [
    ...data.settlements.map((s) => ({
      type: "settlement" as const,
      date: s.paid_on,
      at: s.created_at,
      settlement: s,
      bills: data.settled.filter((b) => b.settlement_id === s.id),
    })),
    // Settled directly on the bill form (no ledger payment).
    ...data.settled
      .filter((b) => !b.settlement_id)
      .map((b) => ({ type: "direct" as const, date: b.settled_on ?? "", at: b.inward_at ?? "", bill: b })),
  ].sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at));

  function undo(s: SettlementRow) {
    startTransition(async () => {
      try {
        const result = await undoSettlement(s.id!);
        if (result.ok) toast.success(result.message);
        else toast.error(result.error);
      } catch {
        toast.error("Could not reach the server. Please try again.");
      }
      setToUndo(null);
    });
  }

  return (
    <div className="rounded-xl border bg-card">
      <h3 className="border-b px-4 py-2.5 text-sm font-semibold text-brand-navy">Payment history</h3>
      {items.length === 0 ? (
        <p className="px-4 py-8 text-center text-sm text-muted-foreground">No payments recorded yet.</p>
      ) : (
        <ol className="divide-y" data-testid="payment-history">
          {items.map((item) =>
            item.type === "settlement" ? (
              <li key={item.settlement.id} className="flex flex-wrap items-start gap-x-4 gap-y-1 px-4 py-3" data-reversed={!!item.settlement.reversed_at || undefined}>
                <div className="w-24 shrink-0 text-sm">{formatDate(item.settlement.paid_on)}</div>
                <div className="min-w-0 flex-1">
                  <p className={item.settlement.reversed_at ? "text-sm text-muted-foreground line-through" : "text-sm font-medium"}>
                    {item.settlement.payment_reference}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {item.settlement.reversed_at
                      ? "Bills reopened"
                      : `${formatNumber(item.settlement.bill_count)} ${item.settlement.bill_count === 1 ? "bill" : "bills"}`}
                    {item.bills.length > 0 && ": "}
                    {item.bills.map((b, i) => (
                      <span key={b.id}>
                        {i > 0 && ", "}
                        <Link href={`/inward/${b.id}`} className="font-mono hover:underline">
                          {b.inward_no}
                        </Link>
                      </span>
                    ))}
                  </p>
                  {item.settlement.notes && <p className="text-xs text-muted-foreground">“{item.settlement.notes}”</p>}
                  <p className="text-xs text-muted-foreground">
                    Recorded by {name(item.settlement.created_by)} on {formatDateTime(item.settlement.created_at)}
                  </p>
                  {item.settlement.reversed_at && (
                    <Badge variant="outline" className="mt-1 border-red-300 bg-red-50 text-red-700">
                      Undone by {name(item.settlement.reversed_by)} on {formatDateTime(item.settlement.reversed_at)}
                    </Badge>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <span className={item.settlement.reversed_at ? "tabular-nums text-muted-foreground" : "font-semibold tabular-nums"}>
                    {formatINR(item.settlement.total_amount)}
                  </span>
                  {isAdmin && !item.settlement.reversed_at && (item.settlement.bill_count ?? 0) > 0 && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Undo settlement ${item.settlement.payment_reference}`}
                      title="Undo this settlement"
                      disabled={pending}
                      onClick={() => setToUndo(item.settlement)}
                    >
                      <RotateCcw />
                    </Button>
                  )}
                </div>
              </li>
            ) : (
              <li key={item.bill.id} className="flex flex-wrap items-start gap-x-4 gap-y-1 px-4 py-3">
                <div className="w-24 shrink-0 text-sm">{formatDate(item.bill.settled_on)}</div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{item.bill.payment_reference}</p>
                  <p className="text-xs text-muted-foreground">
                    Settled on the bill{" "}
                    <Link href={`/inward/${item.bill.id}`} className="font-mono hover:underline">
                      {item.bill.inward_no}
                    </Link>
                  </p>
                </div>
                <span className="font-semibold tabular-nums">{formatINR(item.bill.amount)}</span>
              </li>
            ),
          )}
        </ol>
      )}

      <AlertDialog open={toUndo !== null} onOpenChange={(o) => !o && !pending && setToUndo(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Undo settlement {toUndo?.payment_reference}?</AlertDialogTitle>
            <AlertDialogDescription>
              Use this only if the payment was entered by mistake. Its {formatNumber(toUndo?.bill_count)} bills (
              {formatINR(toUndo?.total_amount)}) go back to Approved for Payment and count as outstanding again. The settlement stays in the
              history, marked as undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Keep it</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              disabled={pending}
              onClick={(e) => {
                e.preventDefault();
                if (toUndo) undo(toUndo);
              }}
            >
              {pending && <Loader2 className="animate-spin" />} Undo settlement
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
