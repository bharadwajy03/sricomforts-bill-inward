"use client";

import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { saveMaster, setMasterActive, type MasterEntity } from "@/app/(portal)/masters/actions";
import { formatINR } from "@/lib/format";
import {
  DRIVER_SETTLEMENT_LABELS,
  PARTY_KIND_LABELS,
  SETTLEMENT_MODE_LABELS,
  SITE_STATUS_LABELS,
  STAFF_ROLE_LABELS,
  optionsFrom,
} from "@/lib/masters/options";
import {
  NONE,
  billTypeSchema,
  categorySchema,
  contractorSchema,
  driverSchema,
  siteSchema,
  staffSchema,
} from "@/lib/masters/schemas";
import { EntityFormDialog, type FieldDef, type FormValues } from "./entity-form-dialog";
import { MasterTable, type Column } from "./master-table";
import {
  str,
  type BillTypeRow,
  type CategoryRow,
  type ContractorRow,
  type DriverRow,
  type SiteRow,
  type StaffRow,
} from "./types";

/** "new" = Add dialog, a row = Edit dialog, null = closed. */
function useEditor<T>() {
  const [editing, setEditing] = useState<T | "new" | null>(null);
  return {
    editing,
    isNew: editing === "new",
    row: editing && editing !== "new" ? editing : null,
    openNew: () => setEditing("new"),
    openEdit: (row: T) => setEditing(row),
    dialog: { open: editing !== null, onOpenChange: (o: boolean) => !o && setEditing(null) },
  };
}

const toggle = (entity: MasterEntity) => (row: { id: string }, active: boolean) => setMasterActive(entity, row.id, active);

const lower = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(" ");

/** Active options, plus the currently selected one even if it was deactivated. */
function activeOptions<T extends { id: string; is_active: boolean }>(rows: T[], label: (r: T) => string, keep?: string | null) {
  return rows
    .filter((r) => r.is_active || r.id === keep)
    .map((r) => ({ value: r.id, label: r.is_active ? label(r) : `${label(r)} (inactive)` }));
}

// ===========================================================================
// Bill types
// ===========================================================================

export function BillTypesTab({ billTypes, categories }: { billTypes: BillTypeRow[]; categories: CategoryRow[] }) {
  const ed = useEditor<BillTypeRow>();
  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const rows = useMemo(
    () =>
      [...billTypes].sort((a, b) => {
        const ca = categoryById.get(a.category_id);
        const cb = categoryById.get(b.category_id);
        return (ca?.sort_order ?? 0) - (cb?.sort_order ?? 0) || (ca?.name ?? "").localeCompare(cb?.name ?? "") || a.name.localeCompare(b.name);
      }),
    [billTypes, categoryById],
  );

  const categoryName = (id: string) => {
    const c = categoryById.get(id);
    return c ? (c.is_active ? c.name : `${c.name} (inactive category)`) : "—";
  };

  const columns: Column<BillTypeRow>[] = [
    {
      header: "Bill type",
      cell: (r) => (
        <div className="flex flex-col items-start gap-1">
          <span className="font-medium">{r.name}</span>
          {r.is_attendance && <Badge variant="secondary">Attendance tracker</Badge>}
        </div>
      ),
    },
    { header: "Submitted by", cell: (r) => PARTY_KIND_LABELS[r.party_kind].replace(" (type the name)", "") },
    { header: "Requires site?", cell: (r) => (r.requires_site ? "Yes" : "No") },
    {
      header: "Grow Smart No.",
      cell: (r) =>
        r.grow_smart_requirement === "mandatory" ? <Badge>Mandatory</Badge> : <Badge variant="outline">Optional</Badge>,
    },
    {
      header: "Default settlement",
      cell: (r) => (r.default_settlement_mode ? SETTLEMENT_MODE_LABELS[r.default_settlement_mode] : "—"),
      className: "hidden xl:table-cell",
    },
  ];

  const row = ed.row;
  const locked = row?.is_attendance ?? false;
  const fields = billTypeFormFields(categories, row);
  const defaults = billTypeFormDefaults(row);

  return (
    <>
      <MasterTable
        noun="bill type"
        nounPlural="bill types"
        addLabel="Add New Bill Type"
        rows={rows}
        columns={columns}
        groupBy={(r) => categoryName(r.category_id)}
        searchText={(r) => lower(r.name, categoryName(r.category_id), PARTY_KIND_LABELS[r.party_kind])}
        rowLabel={(r) => r.name}
        onAdd={ed.openNew}
        onEdit={ed.openEdit}
        onToggleActive={toggle("bill_types")}
        lockedReason={(r) => (r.is_attendance && r.is_active ? "Used by the Labor Attendance tracker — cannot be deactivated." : null)}
      />
      <EntityFormDialog
        {...ed.dialog}
        title={ed.isNew ? "Add New Bill Type" : `Edit bill type`}
        description={
          locked
            ? "This is the Labor Attendance bill type. Its category, site and party settings are fixed because the attendance tracker depends on them."
            : "Bill types appear in the New Bill Inward form."
        }
        fields={fields}
        defaultValues={defaults}
        schema={billTypeSchema}
        submitLabel={ed.isNew ? "Add bill type" : "Save changes"}
        onSubmit={(values) => saveMaster("bill_types", row?.id ?? null, values)}
      />
    </>
  );
}

/** Add/Edit fields for a bill type (also used by quick-add on the inward form). */
export function billTypeFormFields(categories: CategoryRow[], row: BillTypeRow | null): FieldDef[] {
  const locked = row?.is_attendance ?? false;
  return [
    {
      name: "category_id",
      label: "Category",
      kind: "select",
      required: true,
      options: activeOptions(categories, (c) => c.name, row?.category_id),
      placeholder: "Choose a category",
      disabled: locked,
    },
    { name: "name", label: "Bill type name", kind: "text", required: true, placeholder: "e.g. Tea & Snacks Bill", maxLength: 80 },
    {
      name: "requires_site",
      label: "Requires Site Selection?",
      kind: "switch",
      description: "On: the bill must be linked to a site. Off: it can be for the main office.",
      disabled: locked,
    },
    {
      name: "gs_mandatory",
      label: "Grow Smart Unique No. mandatory?",
      kind: "switch",
      description: "On: Mandatory. Off: Optional.",
    },
    {
      name: "party_kind",
      label: "Submitted by / party",
      kind: "select",
      required: true,
      options: optionsFrom(PARTY_KIND_LABELS),
      description: "Decides which list the inward form shows for this bill type.",
      disabled: locked,
    },
    {
      name: "default_settlement_mode",
      label: "Default payment / settlement mode",
      kind: "select",
      options: [{ value: NONE, label: "No default" }, ...optionsFrom(SETTLEMENT_MODE_LABELS)],
    },
  ];
}

export function billTypeFormDefaults(row: BillTypeRow | null, categoryId = ""): FormValues {
  return row
    ? {
        category_id: row.category_id,
        name: row.name,
        requires_site: row.requires_site,
        gs_mandatory: row.grow_smart_requirement === "mandatory",
        party_kind: row.party_kind,
        default_settlement_mode: row.default_settlement_mode ?? NONE,
      }
    : { category_id: categoryId, name: "", requires_site: false, gs_mandatory: false, party_kind: "utility", default_settlement_mode: NONE };
}

// ===========================================================================
// Categories
// ===========================================================================

export function CategoriesTab({ categories, billTypes }: { categories: CategoryRow[]; billTypes: BillTypeRow[] }) {
  const ed = useEditor<CategoryRow>();
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of billTypes) m.set(t.category_id, (m.get(t.category_id) ?? 0) + 1);
    return m;
  }, [billTypes]);
  const rows = useMemo(
    () => [...categories].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)),
    [categories],
  );

  const columns: Column<CategoryRow>[] = [
    { header: "Category", cell: (r) => <span className="font-medium">{r.name}</span> },
    { header: "Bill types", cell: (r) => counts.get(r.id) ?? 0 },
    { header: "Display order", cell: (r) => r.sort_order },
  ];

  const fields: FieldDef[] = [
    { name: "name", label: "Category name", kind: "text", required: true, placeholder: "e.g. Office Bills", maxLength: 80 },
    {
      name: "sort_order",
      label: "Display order",
      kind: "text",
      inputMode: "numeric",
      description: "Smaller numbers are listed first.",
      maxLength: 4,
    },
  ];
  const row = ed.row;
  const nextOrder = Math.max(0, ...categories.map((c) => c.sort_order)) + 10;

  return (
    <>
      <MasterTable
        noun="category"
        nounPlural="categories"
        rows={rows}
        columns={columns}
        searchText={(r) => r.name}
        rowLabel={(r) => r.name}
        onAdd={ed.openNew}
        onEdit={ed.openEdit}
        onToggleActive={toggle("bill_categories")}
      />
      <EntityFormDialog
        {...ed.dialog}
        title={ed.isNew ? "Add category" : "Edit category"}
        description="Categories group the bill types in forms and reports."
        fields={fields}
        defaultValues={row ? { name: row.name, sort_order: str(row.sort_order) } : { name: "", sort_order: str(nextOrder) }}
        schema={categorySchema}
        submitLabel={ed.isNew ? "Add category" : "Save changes"}
        onSubmit={(values) => saveMaster("bill_categories", row?.id ?? null, values)}
      />
    </>
  );
}

// ===========================================================================
// Sites
// ===========================================================================

export function SitesTab({ sites, staff }: { sites: SiteRow[]; staff: StaffRow[] }) {
  const ed = useEditor<SiteRow>();
  const staffById = useMemo(() => new Map(staff.map((s) => [s.id, s])), [staff]);
  const rows = useMemo(() => [...sites].sort((a, b) => a.name.localeCompare(b.name)), [sites]);
  const engineerName = (id: string | null) => (id ? (staffById.get(id)?.name ?? "—") : "Not assigned");

  const columns: Column<SiteRow>[] = [
    { header: "Site / project", cell: (r) => <span className="font-medium">{r.name}</span> },
    { header: "Client", cell: (r) => r.client_name },
    { header: "Location", cell: (r) => r.location ?? "—", className: "hidden lg:table-cell" },
    { header: "Project engineer", cell: (r) => engineerName(r.project_engineer_id) },
    {
      header: "Status",
      cell: (r) =>
        r.status === "active" ? <Badge>Active</Badge> : <Badge variant="secondary">Completed</Badge>,
    },
  ];

  const row = ed.row;
  const engineers = staff.filter((s) => s.role !== "office_staff");
  const fields: FieldDef[] = [
    { name: "name", label: "Site name", kind: "text", required: true, placeholder: "e.g. Gachibowli Tech Park HVAC", maxLength: 120 },
    { name: "client_name", label: "Client name", kind: "text", required: true, maxLength: 120 },
    { name: "location", label: "Location", kind: "text", placeholder: "Area, city", maxLength: 200 },
    {
      name: "project_engineer_id",
      label: "Assigned project engineer",
      kind: "select",
      options: [
        { value: NONE, label: "Not assigned" },
        ...activeOptions(engineers, (s) => `${s.name} (${STAFF_ROLE_LABELS[s.role]})`, row?.project_engineer_id),
      ],
    },
    { name: "status", label: "Status", kind: "select", required: true, options: optionsFrom(SITE_STATUS_LABELS) },
  ];

  return (
    <>
      <MasterTable
        noun="site"
        nounPlural="sites"
        rows={rows}
        columns={columns}
        searchText={(r) => lower(r.name, r.client_name, r.location, engineerName(r.project_engineer_id))}
        rowLabel={(r) => r.name}
        onAdd={ed.openNew}
        onEdit={ed.openEdit}
        onToggleActive={toggle("sites")}
      />
      <EntityFormDialog
        {...ed.dialog}
        title={ed.isNew ? "Add site / project" : "Edit site / project"}
        fields={fields}
        defaultValues={
          row
            ? {
                name: row.name,
                client_name: row.client_name,
                location: str(row.location),
                project_engineer_id: row.project_engineer_id ?? NONE,
                status: row.status,
              }
            : { name: "", client_name: "", location: "", project_engineer_id: NONE, status: "active" }
        }
        schema={siteSchema}
        submitLabel={ed.isNew ? "Add site" : "Save changes"}
        onSubmit={(values) => saveMaster("sites", row?.id ?? null, values)}
      />
    </>
  );
}

// ===========================================================================
// Staff
// ===========================================================================

export function StaffTab({ staff }: { staff: StaffRow[] }) {
  const ed = useEditor<StaffRow>();
  const rows = useMemo(() => [...staff].sort((a, b) => a.name.localeCompare(b.name)), [staff]);

  const columns: Column<StaffRow>[] = [
    { header: "Employee ID", cell: (r) => <span className="font-mono text-xs">{r.employee_id}</span> },
    { header: "Name", cell: (r) => <span className="font-medium">{r.name}</span> },
    { header: "Role", cell: (r) => STAFF_ROLE_LABELS[r.role] },
    { header: "Phone", cell: (r) => r.phone ?? "—" },
  ];

  const fields: FieldDef[] = [
    { name: "employee_id", label: "Employee ID", kind: "text", required: true, uppercase: true, placeholder: "e.g. SC-EMP-006", maxLength: 20 },
    { name: "name", label: "Name", kind: "text", required: true, maxLength: 100 },
    { name: "role", label: "Role", kind: "select", required: true, options: optionsFrom(STAFF_ROLE_LABELS), placeholder: "Choose a role" },
    { name: "phone", label: "Mobile number", kind: "text", inputMode: "tel", placeholder: "10-digit mobile", maxLength: 16 },
  ];
  const row = ed.row;

  return (
    <>
      <MasterTable
        noun="staff member"
        nounPlural="staff"
        rows={rows}
        columns={columns}
        searchText={(r) => lower(r.employee_id, r.name, STAFF_ROLE_LABELS[r.role], r.phone)}
        rowLabel={(r) => r.name}
        onAdd={ed.openNew}
        onEdit={ed.openEdit}
        onToggleActive={toggle("staff")}
      />
      <EntityFormDialog
        {...ed.dialog}
        title={ed.isNew ? "Add engineer / staff" : "Edit engineer / staff"}
        fields={fields}
        defaultValues={
          row
            ? { employee_id: row.employee_id, name: row.name, role: row.role, phone: str(row.phone) }
            : { employee_id: "", name: "", role: "", phone: "" }
        }
        schema={staffSchema}
        submitLabel={ed.isNew ? "Add staff member" : "Save changes"}
        onSubmit={(values) => saveMaster("staff", row?.id ?? null, values)}
      />
    </>
  );
}

// ===========================================================================
// Contractors
// ===========================================================================

export function ContractorsTab({ contractors }: { contractors: ContractorRow[] }) {
  const ed = useEditor<ContractorRow>();
  const rows = useMemo(() => [...contractors].sort((a, b) => a.name.localeCompare(b.name)), [contractors]);

  const columns: Column<ContractorRow>[] = [
    { header: "Contractor / company", cell: (r) => <span className="font-medium">{r.name}</span> },
    { header: "Contact person", cell: (r) => r.contact_person ?? "—" },
    { header: "Phone", cell: (r) => r.phone ?? "—" },
    { header: "GSTIN", cell: (r) => (r.gstin ? <span className="font-mono text-xs">{r.gstin}</span> : "—"), className: "hidden lg:table-cell" },
    { header: "Credit terms", cell: (r) => (r.credit_terms_days === null ? "—" : `Net ${r.credit_terms_days} days`) },
  ];

  const fields: FieldDef[] = [
    { name: "name", label: "Contractor / company name", kind: "text", required: true, maxLength: 120 },
    { name: "contact_person", label: "Contact person", kind: "text", maxLength: 100 },
    { name: "phone", label: "Phone", kind: "text", inputMode: "tel", maxLength: 15 },
    { name: "gstin", label: "GSTIN (optional)", kind: "text", uppercase: true, placeholder: "e.g. 36AABCS1234F1Z5", maxLength: 20 },
    {
      name: "credit_terms_days",
      label: "Credit terms (days)",
      kind: "text",
      inputMode: "numeric",
      placeholder: "e.g. 30",
      description: "Net days allowed before payment is due. Leave empty if none.",
      maxLength: 3,
    },
  ];
  const row = ed.row;

  return (
    <>
      <MasterTable
        noun="contractor"
        nounPlural="contractors"
        rows={rows}
        columns={columns}
        searchText={(r) => lower(r.name, r.contact_person, r.phone, r.gstin)}
        rowLabel={(r) => r.name}
        onAdd={ed.openNew}
        onEdit={ed.openEdit}
        onToggleActive={toggle("contractors")}
      />
      <EntityFormDialog
        {...ed.dialog}
        title={ed.isNew ? "Add contractor / vendor" : "Edit contractor / vendor"}
        fields={fields}
        defaultValues={
          row
            ? {
                name: row.name,
                contact_person: str(row.contact_person),
                phone: str(row.phone),
                gstin: str(row.gstin),
                credit_terms_days: str(row.credit_terms_days),
              }
            : { name: "", contact_person: "", phone: "", gstin: "", credit_terms_days: "" }
        }
        schema={contractorSchema}
        submitLabel={ed.isNew ? "Add contractor" : "Save changes"}
        onSubmit={(values) => saveMaster("contractors", row?.id ?? null, values)}
      />
    </>
  );
}

// ===========================================================================
// Drivers
// ===========================================================================

export function DriversTab({ drivers }: { drivers: DriverRow[] }) {
  const ed = useEditor<DriverRow>();
  const rows = useMemo(() => [...drivers].sort((a, b) => a.name.localeCompare(b.name)), [drivers]);

  const columns: Column<DriverRow>[] = [
    { header: "Driver", cell: (r) => <span className="font-medium">{r.name}</span> },
    { header: "Phone", cell: (r) => r.phone ?? "—" },
    { header: "Vehicle", cell: (r) => (r.vehicle_number ? <span className="font-mono text-xs">{r.vehicle_number}</span> : "—") },
    { header: "Settlement", cell: (r) => DRIVER_SETTLEMENT_LABELS[r.settlement_type] },
    { header: "Rate", cell: (r) => (r.rate_amount === null ? "—" : formatINR(r.rate_amount)), className: "text-right" },
  ];

  const fields: FieldDef[] = [
    { name: "name", label: "Driver name", kind: "text", required: true, maxLength: 100 },
    { name: "phone", label: "Mobile number", kind: "text", inputMode: "tel", placeholder: "10-digit mobile", maxLength: 16 },
    { name: "vehicle_number", label: "Vehicle number", kind: "text", uppercase: true, placeholder: "e.g. TS09AB1234", maxLength: 14 },
    {
      name: "settlement_type",
      label: "Rate / settlement type",
      kind: "select",
      required: true,
      options: optionsFrom(DRIVER_SETTLEMENT_LABELS),
      placeholder: "Choose how the driver is paid",
    },
    { name: "rate_amount", label: "Rate", kind: "text", inputMode: "decimal", prefix: "₹", placeholder: "0.00", maxLength: 14 },
  ];
  const row = ed.row;

  return (
    <>
      <MasterTable
        noun="driver"
        nounPlural="drivers"
        rows={rows}
        columns={columns}
        searchText={(r) => lower(r.name, r.phone, r.vehicle_number)}
        rowLabel={(r) => r.name}
        onAdd={ed.openNew}
        onEdit={ed.openEdit}
        onToggleActive={toggle("drivers")}
      />
      <EntityFormDialog
        {...ed.dialog}
        title={ed.isNew ? "Add driver" : "Edit driver"}
        fields={fields}
        defaultValues={
          row
            ? {
                name: row.name,
                phone: str(row.phone),
                vehicle_number: str(row.vehicle_number),
                settlement_type: row.settlement_type,
                rate_amount: str(row.rate_amount),
              }
            : { name: "", phone: "", vehicle_number: "", settlement_type: "", rate_amount: "" }
        }
        schema={driverSchema}
        submitLabel={ed.isNew ? "Add driver" : "Save changes"}
        onSubmit={(values) => saveMaster("drivers", row?.id ?? null, values)}
      />
    </>
  );
}
