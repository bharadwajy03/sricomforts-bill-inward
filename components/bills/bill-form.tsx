"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Controller, useForm, useFormState, useWatch, type Control, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Clock, ExternalLink, FileText, Loader2, Lock, Plus, Save, Trash2, TriangleAlert, X } from "lucide-react";
import { toast } from "sonner";
import { AttachmentInput } from "@/components/attachment-input";
import { Combobox, type ComboOption } from "@/components/combobox";
import { DateInput } from "@/components/date-input";
import { EntityFormDialog } from "@/components/masters/entity-form-dialog";
import { billTypeFormDefaults, billTypeFormFields } from "@/components/masters/master-tabs";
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
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { createBill, deleteBill, updateBill, type AttachmentChange, type BillActionResult } from "@/app/(portal)/inward/actions";
import { saveMaster } from "@/app/(portal)/masters/actions";
import {
  BILL_STATUS_LABELS,
  PARTY_FIELD_LABEL,
  isLockedFor,
  makeBillSchema,
  normalizeGrowSmart,
  parseAmount,
  statusesFor,
  type BillFormValues,
  type BillStatus,
} from "@/lib/bills/schema";
import type { PreparedFile } from "@/lib/compressFile";
import { formatDate, formatDateTime, formatINR, formatKB, todayISO } from "@/lib/format";
import { SETTLEMENT_MODE_LABELS, STAFF_ROLE_LABELS, optionsFrom } from "@/lib/masters/options";
import { NONE, billTypeSchema as BILL_TYPE_QUICK_SCHEMA } from "@/lib/masters/schemas";
import { createClient } from "@/lib/supabase/client";
import { discardAttachment, getAttachmentUrl, uploadAttachment } from "@/lib/uploadAttachment";
import { cn } from "@/lib/utils";
import type { BillFormMasters, ExistingBill, FormBillType } from "./types";

type Props = {
  role: "admin" | "clerk";
  masters: BillFormMasters;
  /** Present when editing. */
  existing?: ExistingBill;
};

type Duplicate = { id: string; inward_no: string; inward_at: string; amount: number; is_split: boolean; status: BillStatus };

export const EMPTY_BILL: BillFormValues = {
  bill_type_id: "",
  applicable_to: "office",
  site_id: "",
  party_id: "",
  party_name: "",
  grow_smart_no: "",
  is_split: false,
  bill_no: "",
  bill_date: "",
  amount: "",
  settlement_mode: "",
  status: "inwarded",
  settled_on: "",
  payment_reference: "",
  remarks: "",
  inward_date: "",
  inward_time: "",
};

/**
 * New Bill Inward / Edit Bill (PRD §3.B). One screen, keyboard-first:
 * Tab moves through the fields in order, Enter in a dropdown picks and
 * advances, Ctrl+S saves. The bill type drives the rest of the form
 * (site requirement, Grow Smart requirement, party list, default mode).
 */
export function BillForm({ role, masters, existing }: Props) {
  const router = useRouter();
  const isNew = !existing;
  const locked = existing ? isLockedFor(role, existing.status) : false;
  const supabase = useMemo(() => createClient(), []);

  // Bill types added with "+ Add new bill type" before the page data refreshes.
  const [addedTypes, setAddedTypes] = useState<FormBillType[]>([]);
  const billTypes = useMemo(() => {
    const ids = new Set(masters.billTypes.map((t) => t.id));
    return [...masters.billTypes, ...addedTypes.filter((t) => !ids.has(t.id))];
  }, [masters.billTypes, addedTypes]);
  const typeById = useMemo(() => new Map(billTypes.map((t) => [t.id, t])), [billTypes]);

  const resolver = useMemo(
    () =>
      zodResolver(
        makeBillSchema({
          billTypes: typeById,
          role,
          isNew,
          currentBillTypeId: existing?.values.bill_type_id,
          existingInwardDate: existing?.inwardDate,
        }),
      ) as unknown as Resolver<BillFormValues>,
    [typeById, role, isNew, existing],
  );

  const form = useForm<BillFormValues>({
    defaultValues: existing?.values ?? EMPTY_BILL,
    resolver,
    // Fast entry: no messages while moving through the form; after the first
    // save attempt, errors update as each field is corrected.
    mode: "onSubmit",
    reValidateMode: "onChange",
  });
  const { control, setValue, getValues } = form;
  const [billTypeId, applicableTo, growSmart, isSplit, status, amountText, inwardDateText] = useWatch({
    control,
    name: ["bill_type_id", "applicable_to", "grow_smart_no", "is_split", "status", "amount", "inward_date"],
  });
  const billType = typeById.get(billTypeId);

  // ---- Attachment --------------------------------------------------------
  const [prepared, setPrepared] = useState<PreparedFile | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [keptAttachment, setKeptAttachment] = useState(existing?.attachment ?? null);

  // ---- Grow Smart duplicate check (debounced) -----------------------------
  const [duplicates, setDuplicates] = useState<Duplicate[]>([]);
  const gsNormalized = normalizeGrowSmart(growSmart);
  useEffect(() => {
    if (gsNormalized.length < 3) {
      const reset = setTimeout(() => setDuplicates([]), 0);
      return () => clearTimeout(reset);
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      let query = supabase
        .from("bills")
        .select("id, inward_no, inward_at, amount, is_split, status")
        .eq("grow_smart_no", gsNormalized)
        .order("inward_at")
        .limit(10);
      if (existing) query = query.neq("id", existing.id);
      const { data } = await query;
      if (!cancelled) setDuplicates(data ?? []);
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [gsNormalized, supabase, existing]);

  // ---- Bill type drives the rest of the form ------------------------------
  const onBillTypeChange = useCallback(
    (id: string, known?: FormBillType) => {
      const previous = typeById.get(getValues("bill_type_id"));
      const next = known ?? typeById.get(id);
      setValue("bill_type_id", id, { shouldValidate: true, shouldDirty: true });
      if (!next) return;
      if (next.requires_site) setValue("applicable_to", "site", { shouldDirty: true });
      if (next.default_settlement_mode) setValue("settlement_mode", next.default_settlement_mode, { shouldDirty: true });
      if (previous?.party_kind !== next.party_kind) {
        setValue("party_id", "", { shouldDirty: true });
        if (next.party_kind !== "utility") setValue("party_name", "", { shouldDirty: true });
        form.clearErrors(["party_id", "party_name"]);
      }
    },
    [typeById, getValues, setValue, form],
  );

  // ---- Options ------------------------------------------------------------
  const keep = existing?.values;
  const billTypeOptions = useMemo<ComboOption[]>(() => {
    const catById = new Map(masters.categories.map((c) => [c.id, c]));
    return billTypes
      .filter((t) => (t.is_active && (!t.is_attendance || existing?.isAttendance)) || t.id === keep?.bill_type_id)
      .sort((a, b) => {
        const ca = catById.get(a.category_id);
        const cb = catById.get(b.category_id);
        return (ca?.sort_order ?? 0) - (cb?.sort_order ?? 0) || a.name.localeCompare(b.name);
      })
      .map((t) => ({
        value: t.id,
        label: t.is_active ? t.name : `${t.name} (inactive)`,
        group: catById.get(t.category_id)?.name,
        hint: t.grow_smart_requirement === "mandatory" ? "GS required" : undefined,
      }));
  }, [billTypes, masters.categories, keep?.bill_type_id, existing?.isAttendance]);

  const siteOptions = useMemo<ComboOption[]>(
    () =>
      masters.sites
        .filter((s) => (s.is_active && s.status === "active") || s.id === keep?.site_id)
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((s) => ({ value: s.id, label: s.name, hint: s.client_name })),
    [masters.sites, keep?.site_id],
  );

  const partyOptions = useMemo<ComboOption[]>(() => {
    const keepId = keep?.party_id;
    switch (billType?.party_kind) {
      case "staff":
        return masters.staff
          .filter((s) => s.is_active || s.id === keepId)
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((s) => ({ value: s.id, label: s.name, hint: `${STAFF_ROLE_LABELS[s.role]} · ${s.employee_id}` }));
      case "contractor":
        return masters.contractors
          .filter((c) => c.is_active || c.id === keepId)
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((c) => ({ value: c.id, label: c.name }));
      case "driver":
        return masters.drivers
          .filter((d) => d.is_active || d.id === keepId)
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((d) => ({ value: d.id, label: d.name, hint: d.vehicle_number ?? undefined }));
      default:
        return [];
    }
  }, [billType?.party_kind, masters.staff, masters.contractors, masters.drivers, keep?.party_id]);

  // ---- Save ---------------------------------------------------------------
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<{ id: string; inwardNo: string; amount: number } | null>(null);
  const [showInwardOverride, setShowInwardOverride] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const afterSave = useRef<"new" | "open" | "stay">(isNew ? "new" : "stay");

  const blockingDuplicate = duplicates.length > 0 && !isSplit;

  const save = form.handleSubmit(async (_valid, event) => {
    void _valid;
    void event;
    if (compressing || saving) return;
    if (blockingDuplicate) {
      form.setError("grow_smart_no", {
        type: "duplicate",
        message: `Already inwarded as ${duplicates.map((d) => d.inward_no).join(", ")}. Tick “Multi-bill split” if this Grow Smart claim covers several bills.`,
      }, { shouldFocus: true });
      return;
    }
    setSaving(true);
    let uploaded: Awaited<ReturnType<typeof uploadAttachment>> | null = null;
    try {
      if (prepared) {
        try {
          uploaded = await uploadAttachment(supabase, prepared);
        } catch (e) {
          toast.error(e instanceof Error ? e.message : "The attachment could not be uploaded.");
          return;
        }
      }
      const values = getValues();
      let result: BillActionResult;
      try {
        if (isNew) {
          result = await createBill(values, uploaded?.id ?? null);
        } else {
          const change: AttachmentChange = uploaded
            ? { mode: "set", id: uploaded.id }
            : keptAttachment
              ? { mode: "keep" }
              : existing.attachment
                ? { mode: "remove" }
                : { mode: "keep" };
          result = await updateBill(existing.id, values, change);
        }
      } catch {
        result = { ok: false, error: "Could not reach the server. Check your connection and try again." };
      }

      if (!result.ok) {
        if (uploaded) await discardAttachment(supabase, uploaded);
        toast.error(result.error);
        const entries = Object.entries(result.fieldErrors ?? {});
        entries.forEach(([name, message], i) =>
          form.setError(name as keyof BillFormValues, { type: "server", message }, { shouldFocus: i === 0 }),
        );
        return;
      }

      const { id, inwardNo } = result;
      if (isNew && afterSave.current === "open") {
        toast.success(result.message);
        router.push(`/inward/${id}`);
        return;
      }
      if (isNew) {
        toast.success(result.message, {
          action: { label: "Open", onClick: () => router.push(`/inward/${id}`) },
        });
        setLastSaved({ id, inwardNo, amount: parseAmount(values.amount) });
        // Ready for the next bill: keep type, site, dates and mode.
        form.reset({
          ...EMPTY_BILL,
          bill_type_id: values.bill_type_id,
          applicable_to: values.applicable_to,
          site_id: values.site_id,
          bill_date: values.bill_date,
          settlement_mode: values.settlement_mode,
          inward_date: values.inward_date,
          inward_time: values.inward_time,
          party_id: values.party_id,
        });
        setPrepared(null);
        setDuplicates([]);
        setTimeout(() => document.getElementById("field-grow_smart_no")?.focus(), 0);
      } else {
        toast.success(result.message);
        router.refresh();
      }
    } finally {
      setSaving(false);
    }
  });

  // Ctrl+S / ⌘S saves from anywhere on the page.
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  }, [save]);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    // Marks the form as interactive (used by the browser tests).
    if (formRef.current) formRef.current.dataset.ready = "true";
    if (locked) return;
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        afterSave.current = isNew ? "new" : "stay";
        void saveRef.current();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isNew, locked]);

  async function onDelete() {
    if (!existing) return;
    const result = await deleteBill(existing.id);
    if (result.ok) {
      toast.success(result.message);
      router.push("/inward/new");
    } else {
      toast.error(result.error);
    }
  }

  async function viewAttachment(path: string) {
    try {
      window.open(await getAttachmentUrl(supabase, path), "_blank", "noopener");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The attachment could not be opened.");
    }
  }

  const disabled = locked || saving;
  const amount = parseAmount(amountText);
  const maxBillDateISO = isNew ? todayISO() : existing.inwardDate;
  const canDelete = existing && existing.status !== "settled" && (role === "admin" || !locked);
  const statusOptions = statusesFor(role);

  // ---- Render -------------------------------------------------------------
  return (
    <form ref={formRef} onSubmit={(e) => { e.preventDefault(); void save(); }} noValidate className="space-y-4" aria-label={isNew ? "New bill inward" : "Edit bill"}>
      {lastSaved && (
        <div role="status" className="flex flex-wrap items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          <CheckCircle2 className="size-4" />
          Saved <span className="font-mono font-semibold" data-testid="last-inward-no">{lastSaved.inwardNo}</span> · {formatINR(lastSaved.amount)}. Ready for the next bill.
          <Link href={`/inward/${lastSaved.id}`} className="ml-auto inline-flex items-center gap-1 font-medium underline-offset-4 hover:underline">
            Open <ExternalLink className="size-3.5" />
          </Link>
        </div>
      )}

      {locked && (
        <div role="note" className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <Lock className="size-4" />
          This bill is {BILL_STATUS_LABELS[existing!.status].toLowerCase()} and can only be changed by an admin.
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* ---------------- Main column ---------------- */}
        <div className="space-y-5 rounded-xl border bg-card p-4 md:p-5">
          {/* Inward no + date/time */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <p className="text-sm font-medium">Inward ID</p>
              <p className="flex h-9 items-center rounded-lg border bg-muted/50 px-2.5 font-mono text-sm" data-testid="inward-no">
                {existing ? existing.inwardNo : <span className="font-sans text-muted-foreground">Assigned automatically on save</span>}
              </p>
            </div>
            <div className="space-y-1.5">
              <p className="text-sm font-medium">Inward date &amp; time</p>
              {existing ? (
                <p className="flex h-9 items-center rounded-lg border bg-muted/50 px-2.5 text-sm">{formatDateTime(existing.inwardAt)}</p>
              ) : !showInwardOverride && !inwardDateText ? (
                <div className="flex h-9 items-center gap-2 rounded-lg border bg-muted/50 px-2.5 text-sm">
                  <Clock className="size-4 text-muted-foreground" />
                  Now (when saved)
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="ml-auto h-auto p-0"
                    tabIndex={-1}
                    onClick={() => {
                      const now = new Date();
                      setValue("inward_date", formatDate(now));
                      setValue("inward_time", now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" }));
                      setShowInwardOverride(true);
                    }}
                    disabled={disabled}
                  >
                    Received earlier?
                  </Button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <Controller
                    control={control}
                    name="inward_date"
                    render={({ field, fieldState }) => (
                      <DateInput
                        id="field-inward_date"
                        aria-label="Inward date"
                        className="flex-1"
                        value={field.value}
                        onChange={field.onChange}
                        onBlur={field.onBlur}
                        ref={field.ref}
                        maxISO={todayISO()}
                        invalid={fieldState.invalid}
                        disabled={disabled}
                      />
                    )}
                  />
                  <Controller
                    control={control}
                    name="inward_time"
                    render={({ field, fieldState }) => (
                      <Input
                        {...field}
                        id="field-inward_time"
                        aria-label="Inward time (24-hour)"
                        placeholder="HH:MM"
                        inputMode="numeric"
                        maxLength={5}
                        className="w-20"
                        aria-invalid={fieldState.invalid || undefined}
                        disabled={disabled}
                      />
                    )}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Use the current time"
                    title="Use the current time"
                    onClick={() => {
                      setValue("inward_date", "");
                      setValue("inward_time", "");
                      form.clearErrors(["inward_date", "inward_time"]);
                      setShowInwardOverride(false);
                    }}
                    disabled={disabled}
                  >
                    <X />
                  </Button>
                </div>
              )}
              <ErrorFor control={control} names={["inward_date", "inward_time"]} />
            </div>
          </div>

          {/* Bill type */}
          <Controller
            control={control}
            name="bill_type_id"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="field-bill_type_id">
                  Bill category &amp; type <Req />
                </FieldLabel>
                <Combobox
                  id="field-bill_type_id"
                  buttonRef={field.ref}
                  value={field.value}
                  onChange={onBillTypeChange}
                  onBlur={field.onBlur}
                  options={billTypeOptions}
                  placeholder="Choose the bill type…"
                  searchPlaceholder="Search bill types…"
                  invalid={fieldState.invalid}
                  disabled={disabled || existing?.isAttendance}
                  footer={(close) => (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="w-full justify-start"
                      onClick={() => {
                        close();
                        setQuickAddOpen(true);
                      }}
                    >
                      <Plus /> Add new bill type
                    </Button>
                  )}
                />
                {billType && (
                  <FieldDescription>
                    {billType.requires_site ? "Needs a site" : "Office or site"} · Grow Smart No.{" "}
                    {billType.grow_smart_requirement === "mandatory" ? "mandatory" : "optional"}
                    {existing?.isAttendance && " · Attendance sheet details are edited on the Labor Attendance page"}
                  </FieldDescription>
                )}
                {fieldState.error && <FieldError errors={[fieldState.error]} />}
              </Field>
            )}
          />

          {/* Applicable to + site */}
          <div className="grid gap-4 sm:grid-cols-[auto_minmax(0,1fr)]">
            <Controller
              control={control}
              name="applicable_to"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel id="label-applicable_to">Applicable to <Req /></FieldLabel>
                  <SegmentedToggle
                    labelledBy="label-applicable_to"
                    value={field.value}
                    onChange={(v) => {
                      field.onChange(v);
                      if (v === "office") setValue("site_id", "");
                    }}
                    options={[
                      { value: "office", label: "Main Office", disabled: billType?.requires_site },
                      { value: "site", label: "Specific Site / Project" },
                    ]}
                    disabled={disabled}
                  />
                  {fieldState.error && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />
            {applicableTo === "site" && (
              <Controller
                control={control}
                name="site_id"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="field-site_id">Site / project <Req /></FieldLabel>
                    <Combobox
                      id="field-site_id"
                      buttonRef={field.ref}
                      value={field.value}
                      onChange={(v) => field.onChange(v)}
                      onBlur={field.onBlur}
                      options={siteOptions}
                      placeholder="Choose the site…"
                      searchPlaceholder="Search sites or clients…"
                      emptyText="No active site matches. Add it in Master Data."
                      invalid={fieldState.invalid}
                      disabled={disabled}
                    />
                    {fieldState.error && <FieldError errors={[fieldState.error]} />}
                  </Field>
                )}
              />
            )}
          </div>

          {/* Party */}
          {billType && billType.party_kind !== "none" && (
            billType.party_kind === "utility" ? (
              <Controller
                control={control}
                name="party_name"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="field-party_name">{PARTY_FIELD_LABEL.utility} <Req /></FieldLabel>
                    <Input
                      {...field}
                      id="field-party_name"
                      list="party-name-suggestions"
                      autoComplete="off"
                      maxLength={120}
                      placeholder="e.g. TSSPDCL, Bisleri, DTDC"
                      aria-invalid={fieldState.invalid || undefined}
                      disabled={disabled}
                    />
                    <datalist id="party-name-suggestions">
                      {masters.partyNames.map((n) => (
                        <option key={n} value={n} />
                      ))}
                    </datalist>
                    {fieldState.error && <FieldError errors={[fieldState.error]} />}
                  </Field>
                )}
              />
            ) : (
              <Controller
                control={control}
                name="party_id"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="field-party_id">{PARTY_FIELD_LABEL[billType.party_kind]} <Req /></FieldLabel>
                    <Combobox
                      id="field-party_id"
                      buttonRef={field.ref}
                      value={field.value}
                      onChange={(v) => field.onChange(v)}
                      onBlur={field.onBlur}
                      options={partyOptions}
                      placeholder="Choose…"
                      searchPlaceholder="Type a name…"
                      emptyText="No match. Add them in Master Data."
                      invalid={fieldState.invalid}
                      disabled={disabled}
                    />
                    {fieldState.error && <FieldError errors={[fieldState.error]} />}
                  </Field>
                )}
              />
            )
          )}

          {/* Grow Smart */}
          <div className="space-y-2">
            <Controller
              control={control}
              name="grow_smart_no"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="field-grow_smart_no">
                    Grow Smart Unique Number {billType?.grow_smart_requirement === "mandatory" ? <Req /> : <span className="font-normal text-muted-foreground">(optional)</span>}
                  </FieldLabel>
                  <Input
                    {...field}
                    id="field-grow_smart_no"
                    autoComplete="off"
                    spellCheck={false}
                    maxLength={40}
                    placeholder="e.g. GS-2026-8841"
                    className="font-mono uppercase placeholder:font-sans placeholder:normal-case"
                    aria-invalid={fieldState.invalid || undefined}
                    disabled={disabled}
                  />
                  {fieldState.error && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />
            {duplicates.length > 0 && (
              <div role="alert" data-testid="gs-duplicate" className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
                <p className="flex items-center gap-2 font-medium">
                  <TriangleAlert className="size-4" />
                  {gsNormalized} is already inwarded:
                </p>
                <ul className="space-y-1 pl-6">
                  {duplicates.map((d) => (
                    <li key={d.id}>
                      <Link href={`/inward/${d.id}`} target="_blank" className="font-mono font-medium underline-offset-4 hover:underline">
                        {d.inward_no}
                      </Link>{" "}
                      · {formatDate(d.inward_at)} · {formatINR(d.amount)} · {BILL_STATUS_LABELS[d.status]}
                      {d.is_split && " · split"}
                    </li>
                  ))}
                </ul>
                <Controller
                  control={control}
                  name="is_split"
                  render={({ field }) => (
                    <label className="flex items-start gap-2 pl-6">
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={(c) => {
                          field.onChange(c === true);
                          if (c === true) form.clearErrors("grow_smart_no");
                        }}
                        disabled={disabled}
                        aria-label="Multi-bill split"
                      />
                      <span>
                        <span className="font-medium">Multi-bill split</span> — this Grow Smart claim covers several physical bills.
                      </span>
                    </label>
                  )}
                />
              </div>
            )}
            {duplicates.length === 0 && isSplit && gsNormalized && (
              <p className="text-xs text-muted-foreground">Marked as a multi-bill split.</p>
            )}
          </div>

          {/* Bill no / date / amount */}
          <div className="grid gap-4 sm:grid-cols-3">
            <Controller
              control={control}
              name="bill_no"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="field-bill_no">Bill / invoice no.</FieldLabel>
                  <Input {...field} id="field-bill_no" autoComplete="off" maxLength={60} aria-invalid={fieldState.invalid || undefined} disabled={disabled} />
                  {fieldState.error && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />
            <Controller
              control={control}
              name="bill_date"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="field-bill_date">Bill date <Req /></FieldLabel>
                  <DateInput
                    id="field-bill_date"
                    ref={field.ref}
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    maxISO={maxBillDateISO}
                    invalid={fieldState.invalid}
                    disabled={disabled}
                  />
                  {fieldState.error && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />
            <Controller
              control={control}
              name="amount"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="field-amount">Bill amount <Req /></FieldLabel>
                  <div className="relative">
                    <span className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-sm text-muted-foreground">₹</span>
                    <Input
                      {...field}
                      id="field-amount"
                      inputMode="decimal"
                      autoComplete="off"
                      maxLength={16}
                      placeholder="0.00"
                      className="pl-6 text-right tabular-nums"
                      aria-invalid={fieldState.invalid || undefined}
                      disabled={disabled}
                    />
                  </div>
                  {fieldState.error ? (
                    <FieldError errors={[fieldState.error]} />
                  ) : (
                    Number.isFinite(amount) && amount > 0 && <FieldDescription className="text-right tabular-nums" data-testid="amount-preview">{formatINR(amount)}</FieldDescription>
                  )}
                </Field>
              )}
            />
          </div>

          {/* Settlement mode */}
          <Controller
            control={control}
            name="settlement_mode"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="field-settlement_mode">Payment / settlement mode <Req /></FieldLabel>
                <Select value={field.value} onValueChange={(v) => { field.onChange(v); field.onBlur(); }} disabled={disabled}>
                  <SelectTrigger id="field-settlement_mode" ref={field.ref} className="w-full sm:w-72" aria-invalid={fieldState.invalid || undefined}>
                    <SelectValue placeholder="Choose…" />
                  </SelectTrigger>
                  <SelectContent>
                    {optionsFrom(SETTLEMENT_MODE_LABELS).map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {fieldState.error && <FieldError errors={[fieldState.error]} />}
              </Field>
            )}
          />

          {/* Remarks */}
          <Controller
            control={control}
            name="remarks"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="field-remarks">Remarks / notes</FieldLabel>
                <Textarea
                  {...field}
                  id="field-remarks"
                  rows={2}
                  maxLength={500}
                  placeholder="e.g. Missing GST number, original receipt awaited"
                  aria-invalid={fieldState.invalid || undefined}
                  disabled={disabled}
                />
                {fieldState.error && <FieldError errors={[fieldState.error]} />}
              </Field>
            )}
          />
        </div>

        {/* ---------------- Side column ---------------- */}
        <div className="space-y-4">
          <div className="space-y-2 rounded-xl border bg-card p-4">
            <p className="text-sm font-medium">Bill attachment</p>
            {keptAttachment && !prepared ? (
              <div className="flex items-center gap-3 rounded-lg border p-3 text-sm" data-testid="existing-attachment">
                <FileText className="size-8 shrink-0 text-brand-blue" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{keptAttachment.originalName ?? "Attachment"}</p>
                  <p className="text-xs text-muted-foreground">{formatKB(keptAttachment.sizeKb)} stored</p>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={() => viewAttachment(keptAttachment.path)}>
                  View
                </Button>
                {!disabled && (
                  <Button type="button" variant="ghost" size="icon-sm" aria-label="Remove attachment" onClick={() => setKeptAttachment(null)}>
                    <X />
                  </Button>
                )}
              </div>
            ) : (
              <AttachmentInput
                id="field-attachment"
                value={prepared}
                onChange={setPrepared}
                onBusyChange={setCompressing}
                disabled={disabled}
              />
            )}
            {existing?.attachment && !keptAttachment && !prepared && !disabled && (
              <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={() => setKeptAttachment(existing.attachment)}>
                Undo remove
              </Button>
            )}
          </div>

          <div className="space-y-3 rounded-xl border bg-card p-4">
            <Controller
              control={control}
              name="status"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="field-status">Workflow status</FieldLabel>
                  {locked ? (
                    <Badge variant="secondary" className="w-fit">{BILL_STATUS_LABELS[existing!.status]}</Badge>
                  ) : (
                    <Select value={field.value} onValueChange={(v) => { field.onChange(v); field.onBlur(); }} disabled={disabled}>
                      <SelectTrigger id="field-status" ref={field.ref} className="w-full" aria-invalid={fieldState.invalid || undefined}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {statusOptions.map((s, i) => (
                          <SelectItem key={s} value={s}>
                            {i + 1}. {BILL_STATUS_LABELS[s]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  {role === "clerk" && !locked && (
                    <FieldDescription>Approval and settlement are done by an admin.</FieldDescription>
                  )}
                  {fieldState.error && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />
            {status === "settled" && !locked && (
              <div className="grid gap-3">
                <Controller
                  control={control}
                  name="settled_on"
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor="field-settled_on">Settlement date <Req /></FieldLabel>
                      <DateInput id="field-settled_on" ref={field.ref} value={field.value} onChange={field.onChange} onBlur={field.onBlur} maxISO={todayISO()} invalid={fieldState.invalid} disabled={disabled} />
                      {fieldState.error && <FieldError errors={[fieldState.error]} />}
                    </Field>
                  )}
                />
                <Controller
                  control={control}
                  name="payment_reference"
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor="field-payment_reference">Payment reference <Req /></FieldLabel>
                      <Input {...field} id="field-payment_reference" maxLength={100} placeholder="UTR / cheque no. / cash voucher" aria-invalid={fieldState.invalid || undefined} disabled={disabled} />
                      {fieldState.error && <FieldError errors={[fieldState.error]} />}
                    </Field>
                  )}
                />
              </div>
            )}
          </div>

          {!locked && (
            <div className="space-y-2 rounded-xl border bg-card p-4">
              {isNew ? (
                <>
                  <Button type="submit" className="w-full" disabled={saving || compressing} onClick={() => (afterSave.current = "new")}>
                    {saving ? <Loader2 className="animate-spin" /> : <Save />} Save &amp; New
                    <kbd className="ml-auto hidden rounded border border-white/30 px-1 text-[10px] md:inline">Ctrl+S</kbd>
                  </Button>
                  <Button type="submit" variant="outline" className="w-full" disabled={saving || compressing} onClick={() => (afterSave.current = "open")}>
                    Save &amp; open bill
                  </Button>
                </>
              ) : (
                <Button type="submit" className="w-full" disabled={saving || compressing} onClick={() => (afterSave.current = "stay")}>
                  {saving ? <Loader2 className="animate-spin" /> : <Save />} Save changes
                  <kbd className="ml-auto hidden rounded border border-white/30 px-1 text-[10px] md:inline">Ctrl+S</kbd>
                </Button>
              )}
              {compressing && <p className="text-center text-xs text-muted-foreground">Wait for the photo to finish compressing…</p>}
              {canDelete && (
                <Button type="button" variant="ghost" className="w-full text-destructive hover:text-destructive" onClick={() => setConfirmDelete(true)} disabled={saving}>
                  <Trash2 /> Delete bill
                </Button>
              )}
            </div>
          )}
          {locked && canDelete && (
            <Button type="button" variant="ghost" className="w-full text-destructive" onClick={() => setConfirmDelete(true)}>
              <Trash2 /> Delete bill
            </Button>
          )}
        </div>
      </div>

      {/* Quick-add bill type */}
      <EntityFormDialog
        open={quickAddOpen}
        onOpenChange={setQuickAddOpen}
        title="Add New Bill Type"
        description="It is added to Master Data and selected for this bill."
        fields={billTypeFormFields(
          masters.categories.map((c) => ({ ...c, created_at: "", created_by: null, updated_at: "", updated_by: null })),
          null,
        )}
        defaultValues={billTypeFormDefaults(null)}
        schema={BILL_TYPE_QUICK_SCHEMA}
        submitLabel="Add bill type"
        onSubmit={(values) => saveMaster("bill_types", null, values)}
        onSaved={(values, id) => {
          if (!id) return;
          const added: FormBillType = {
            id,
            name: String(values.name).trim(),
            category_id: String(values.category_id),
            requires_site: values.requires_site === true,
            grow_smart_requirement: values.gs_mandatory === true ? "mandatory" : "optional",
            party_kind: values.party_kind as FormBillType["party_kind"],
            default_settlement_mode: values.default_settlement_mode === NONE ? null : (values.default_settlement_mode as FormBillType["default_settlement_mode"]),
            is_attendance: false,
            is_active: true,
          };
          setAddedTypes((list) => [...list, added]);
          onBillTypeChange(id, added);
        }}
      />

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {existing?.inwardNo}?</AlertDialogTitle>
            <AlertDialogDescription>
              The bill and its attachment are removed permanently. The inward number is not reused.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep bill</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-white hover:bg-destructive/90" onClick={onDelete}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  );
}

function Req() {
  return <span className="text-destructive" aria-hidden>*</span>;
}

function ErrorFor({ control, names }: { control: Control<BillFormValues>; names: (keyof BillFormValues)[] }) {
  const { errors: all } = useFormState({ control, name: names });
  const errors = names.map((n) => all[n]).filter(Boolean);
  return errors.length ? <FieldError errors={errors} /> : null;
}

function SegmentedToggle({
  value,
  onChange,
  options,
  disabled,
  labelledBy,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string; disabled?: boolean }[];
  disabled?: boolean;
  labelledBy: string;
}) {
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className="inline-flex h-9 w-fit rounded-lg border bg-muted/40 p-0.5">
      {options.map((o) => {
        const checked = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={checked}
            disabled={disabled || o.disabled}
            tabIndex={checked ? 0 : -1}
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                e.preventDefault();
                const enabled = options.filter((x) => !x.disabled);
                const i = enabled.findIndex((x) => x.value === value);
                const next = enabled[(i + (e.key === "ArrowRight" ? 1 : enabled.length - 1)) % enabled.length];
                onChange(next.value);
                (e.currentTarget.parentElement?.querySelector(`[data-value="${next.value}"]`) as HTMLElement | null)?.focus();
              }
            }}
            data-value={o.value}
            className={cn(
              "rounded-md px-3 text-sm whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-50",
              checked ? "bg-background font-medium text-brand-navy shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
