import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { BillForm } from "@/components/bills/bill-form";
import type { ExistingBill } from "@/components/bills/types";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser } from "@/lib/auth/session";
import { BILL_STATUS_LABELS, isoToDDMMYYYY, type BillStatus } from "@/lib/bills/schema";
import { loadBillFormMasters } from "@/lib/bills/load";
import { formatDateTime, todayISO } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Bill" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function BillPage({ params }: PageProps<"/inward/[id]">) {
  return (
    <div className="space-y-4">
      <Link href="/inward/new" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> New Bill Inward
      </Link>
      <Suspense fallback={<Skeleton className="h-[600px] w-full rounded-xl" />}>
        <Bill params={params} />
      </Suspense>
    </div>
  );
}

async function Bill({ params }: { params: PageProps<"/inward/[id]">["params"] }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const user = await getCurrentUser();
  const supabase = await createClient();
  const [{ data: bill, error }, masters, { data: history }] = await Promise.all([
    supabase
      .from("bills")
      .select("*, bill_types(name, is_attendance), attachments(id, storage_path, mime_type, compressed_size_kb, original_filename)")
      .eq("id", id)
      .maybeSingle(),
    loadBillFormMasters(supabase),
    supabase.from("bill_status_history").select("id, from_status, to_status, changed_by, changed_at").eq("bill_id", id).order("changed_at"),
  ]);
  if (error) throw new Error(`Could not load the bill: ${error.message}`);
  if (!bill) notFound();

  const userIds = [...new Set([bill.created_by, bill.updated_by, ...(history ?? []).map((h) => h.changed_by)].filter((x): x is string => !!x))];
  const { data: names } = await supabase.rpc("user_display_names", { p_ids: userIds });
  const nameOf = (uid: string | null) => (uid ? (names?.find((n) => n.id === uid)?.full_name ?? "a former user") : "system");

  const attachment = bill.attachments;
  const existing: ExistingBill = {
    id: bill.id,
    inwardNo: bill.inward_no,
    inwardAt: bill.inward_at,
    inwardDate: todayISO(new Date(bill.inward_at)),
    status: bill.status,
    isAttendance: bill.bill_types?.is_attendance ?? false,
    attachment: attachment
      ? {
          id: attachment.id,
          path: attachment.storage_path,
          mimeType: attachment.mime_type,
          sizeKb: attachment.compressed_size_kb,
          originalName: attachment.original_filename,
        }
      : null,
    values: {
      bill_type_id: bill.bill_type_id,
      applicable_to: bill.applicable_to,
      site_id: bill.site_id ?? "",
      party_id: bill.staff_id ?? bill.contractor_id ?? bill.driver_id ?? "",
      party_name: bill.party_name ?? "",
      grow_smart_no: bill.grow_smart_no ?? "",
      is_split: bill.is_split,
      bill_no: bill.bill_no ?? "",
      bill_date: isoToDDMMYYYY(bill.bill_date),
      amount: String(Number(bill.amount)),
      settlement_mode: bill.settlement_mode,
      status: bill.status,
      settled_on: isoToDDMMYYYY(bill.settled_on),
      payment_reference: bill.payment_reference ?? "",
      remarks: bill.remarks ?? "",
      inward_date: "",
      inward_time: "",
    },
  };

  return (
    <>
      <div>
        <h1 className="text-2xl font-semibold text-brand-navy">
          <span className="font-mono">{bill.inward_no}</span>
          <span className="ml-3 text-base font-normal text-muted-foreground">{bill.bill_types?.name}</span>
        </h1>
        <p className="text-sm text-muted-foreground">
          Entered by {nameOf(bill.created_by)} on {formatDateTime(bill.created_at)}
          {bill.updated_at !== bill.created_at && ` · last changed by ${nameOf(bill.updated_by)} on ${formatDateTime(bill.updated_at)}`}
        </p>
      </div>

      {/* Remount after each save so the form starts from the saved values. */}
      <BillForm key={bill.updated_at} role={user.role} masters={masters} existing={existing} />

      {history && history.length > 0 && (
        <section className="rounded-xl border bg-card" aria-labelledby="history-heading">
          <h2 id="history-heading" className="border-b px-4 py-2.5 text-sm font-semibold text-brand-navy">
            Status history
          </h2>
          <ol className="divide-y text-sm" data-testid="status-history">
            {history.map((h) => (
              <li key={h.id} className="flex flex-wrap gap-x-3 px-4 py-2">
                <span className="w-40 text-muted-foreground">{formatDateTime(h.changed_at)}</span>
                <span className="font-medium">
                  {h.from_status ? `${BILL_STATUS_LABELS[h.from_status as BillStatus]} → ` : ""}
                  {BILL_STATUS_LABELS[h.to_status as BillStatus]}
                </span>
                <span className="text-muted-foreground">by {nameOf(h.changed_by)}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </>
  );
}
