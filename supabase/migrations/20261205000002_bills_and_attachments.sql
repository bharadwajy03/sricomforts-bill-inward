-- =============================================================================
-- 0002 · Transactional tables: attachments, settlements, bills, history,
--        attendance sheets, inward number counters
-- See PLAN.md §1.3
-- =============================================================================

-- ---------------------------------------------------------------------------
-- attachments — metadata for compressed files in the bill-attachments bucket
-- ---------------------------------------------------------------------------
create table public.attachments (
  id                  uuid primary key default gen_random_uuid(),
  bucket              text not null default 'bill-attachments' check (bucket = 'bill-attachments'),
  storage_path        text not null check (storage_path ~ '^[0-9]{4}/[0-9]{2}/[0-9a-f-]{36}\.(jpg|pdf)$'),
  mime_type           text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  original_filename   text check (length(original_filename) <= 255),
  original_size_kb    numeric(10, 1) not null check (original_size_kb > 0),
  compressed_size_kb  numeric(10, 1) not null check (compressed_size_kb > 0 and compressed_size_kb <= 1024),
  was_compressed      boolean not null,
  created_at          timestamptz not null default now(),
  created_by          uuid,
  updated_at          timestamptz not null default now(),
  updated_by          uuid
);

create unique index attachments_storage_path_key on public.attachments (storage_path);

comment on column public.attachments.original_size_kb is 'File size before client-side compression (KB).';
comment on column public.attachments.compressed_size_kb is 'File size actually stored (KB). Capped at 1 MB like the bucket.';

-- ---------------------------------------------------------------------------
-- settlements — one payment covering one or more contractor/driver bills.
-- The paid total is derived from the linked bills (see v_settlements).
-- ---------------------------------------------------------------------------
create table public.settlements (
  id                 uuid primary key default gen_random_uuid(),
  contractor_id      uuid references public.contractors (id),
  driver_id          uuid references public.drivers (id),
  paid_on            date not null,
  payment_reference  text not null check (length(btrim(payment_reference)) between 1 and 100),
  notes              text check (length(notes) <= 500),
  created_at         timestamptz not null default now(),
  created_by         uuid,
  updated_at         timestamptz not null default now(),
  updated_by         uuid,
  constraint settlements_one_party check (num_nonnulls(contractor_id, driver_id) = 1)
);

create index settlements_contractor_idx on public.settlements (contractor_id);
create index settlements_driver_idx on public.settlements (driver_id);

-- ---------------------------------------------------------------------------
-- inward_counters — per-calendar-year sequence for SC-INW-YYYY-NNNN
-- ---------------------------------------------------------------------------
create table public.inward_counters (
  year     int primary key check (year between 2000 and 2999),
  last_no  int not null default 0 check (last_no >= 0)
);

-- ---------------------------------------------------------------------------
-- bills — the inward register
-- ---------------------------------------------------------------------------
create table public.bills (
  id                 uuid primary key default gen_random_uuid(),
  inward_no          text not null,             -- set by trigger; never typed by users
  inward_at          timestamptz not null default now(),
  bill_type_id       uuid not null references public.bill_types (id),
  applicable_to      public.applicable_to not null,
  site_id            uuid references public.sites (id),
  staff_id           uuid references public.staff (id),
  contractor_id      uuid references public.contractors (id),
  driver_id          uuid references public.drivers (id),
  party_name         text check (length(party_name) <= 120),   -- utility providers (free text)
  grow_smart_no      text check (length(grow_smart_no) <= 40),
  is_split           boolean not null default false,
  bill_no            text check (length(bill_no) <= 60),
  bill_date          date not null,
  amount             numeric(12, 2) not null check (amount > 0 and amount < 10000000000),
  settlement_mode    public.settlement_mode not null,
  status             public.bill_status not null default 'inwarded',
  matched_at         timestamptz,
  matched_by         uuid,
  approved_at        timestamptz,
  approved_by        uuid,
  settled_on         date,
  payment_reference  text check (length(payment_reference) <= 100),
  settlement_id      uuid references public.settlements (id),
  attachment_id      uuid references public.attachments (id) on delete set null,
  remarks            text check (length(remarks) <= 500),
  created_at         timestamptz not null default now(),
  created_by         uuid,
  updated_at         timestamptz not null default now(),
  updated_by         uuid,

  constraint bills_site_matches_scope
    check ((applicable_to = 'site') = (site_id is not null)),
  constraint bills_single_party
    check (num_nonnulls(staff_id, contractor_id, driver_id) <= 1),
  constraint bills_settled_has_payment
    check (status <> 'settled' or (settled_on is not null and payment_reference is not null))
);

create unique index bills_inward_no_key on public.bills (inward_no);
create unique index bills_attachment_key on public.bills (attachment_id) where attachment_id is not null;
-- Grow Smart duplicate rule: one non-split bill per Grow Smart number.
create unique index bills_grow_smart_unique
  on public.bills (grow_smart_no) where grow_smart_no is not null and not is_split;
create index bills_grow_smart_idx on public.bills (grow_smart_no) where grow_smart_no is not null;
create index bills_inward_at_idx on public.bills (inward_at desc);
create index bills_bill_type_idx on public.bills (bill_type_id);
create index bills_site_idx on public.bills (site_id) where site_id is not null;
create index bills_status_idx on public.bills (status);
create index bills_staff_idx on public.bills (staff_id) where staff_id is not null;
create index bills_contractor_idx on public.bills (contractor_id) where contractor_id is not null;
create index bills_driver_idx on public.bills (driver_id) where driver_id is not null;
create index bills_settlement_idx on public.bills (settlement_id) where settlement_id is not null;

comment on column public.bills.grow_smart_no is 'Grow Smart (SAP) unique number, stored trimmed and upper-case.';
comment on column public.bills.is_split is 'True when one Grow Smart number legitimately covers several physical bills.';

-- ---------------------------------------------------------------------------
-- bill_status_history — workflow audit trail (written by trigger only)
-- ---------------------------------------------------------------------------
create table public.bill_status_history (
  id           bigint generated always as identity primary key,
  bill_id      uuid not null references public.bills (id) on delete cascade,
  from_status  public.bill_status,
  to_status    public.bill_status not null,
  changed_by   uuid,
  changed_at   timestamptz not null default now(),
  note         text
);

create index bill_status_history_bill_idx on public.bill_status_history (bill_id, changed_at);

-- ---------------------------------------------------------------------------
-- attendance_sheets — monthly labor/helper sheet details. The money,
-- attachment and settlement status live on the linked bill.
-- ---------------------------------------------------------------------------
create table public.attendance_sheets (
  id                   uuid primary key default gen_random_uuid(),
  site_id              uuid not null references public.sites (id),
  period_month         date not null check (extract(day from period_month) = 1),
  project_engineer_id  uuid references public.staff (id),
  helpers_count        int not null check (helpers_count between 1 and 1000),
  man_days             numeric(6, 1) not null check (man_days > 0),
  bill_id              uuid not null references public.bills (id) on delete cascade,
  created_at           timestamptz not null default now(),
  created_by           uuid,
  updated_at           timestamptz not null default now(),
  updated_by           uuid,
  constraint attendance_sheets_site_month_key unique (site_id, period_month),
  constraint attendance_sheets_bill_key unique (bill_id)
);

create index attendance_sheets_period_idx on public.attendance_sheets (period_month);

-- ---------------------------------------------------------------------------
-- Audit triggers
-- ---------------------------------------------------------------------------
create trigger trg_attachments_z_audit before insert or update on public.attachments
  for each row execute function public.set_audit_fields();
create trigger trg_settlements_z_audit before insert or update on public.settlements
  for each row execute function public.set_audit_fields();
create trigger trg_bills_z_audit before insert or update on public.bills
  for each row execute function public.set_audit_fields();
create trigger trg_attendance_sheets_z_audit before insert or update on public.attendance_sheets
  for each row execute function public.set_audit_fields();
