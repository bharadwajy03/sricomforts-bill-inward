-- =============================================================================
-- 0001 · Enums, user profiles and master data
-- Sri Comforts Bill Inward Portal — see PLAN.md §1.2–1.3
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.app_role as enum ('admin', 'clerk');

create type public.staff_role as enum ('site_engineer', 'project_engineer', 'office_staff');

create type public.site_status as enum ('active', 'completed');

-- Which "Submitted By / Party" list the inward form shows for a bill type.
create type public.party_kind as enum ('staff', 'contractor', 'driver', 'utility', 'none');

create type public.gs_requirement as enum ('optional', 'mandatory');

create type public.applicable_to as enum ('office', 'site');

create type public.settlement_mode as enum (
  'credit_pay_later',
  'engineer_reimbursement',
  'office_cash_upi',
  'monthly_settlement'
);

create type public.bill_status as enum (
  'inwarded',
  'matched_grow_smart',
  'approved_for_payment',
  'settled'
);

create type public.driver_settlement_type as enum ('per_trip', 'per_day', 'monthly');

-- ---------------------------------------------------------------------------
-- Generic audit trigger: created_* / updated_* always come from the session,
-- never from the client payload.
-- ---------------------------------------------------------------------------
create function public.set_audit_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.created_by := auth.uid();
  else
    new.created_at := old.created_at;
    new.created_by := old.created_by;
  end if;
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles — one row per auth user (created by trigger in migration 0003)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text,
  full_name   text not null default '',
  role        public.app_role not null default 'clerk',
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

comment on table public.profiles is 'Portal users. role/is_active are managed by admins only.';

-- ---------------------------------------------------------------------------
-- bill_categories
-- ---------------------------------------------------------------------------
create table public.bill_categories (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(btrim(name)) between 2 and 80),
  sort_order  int not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  created_by  uuid,
  updated_at  timestamptz not null default now(),
  updated_by  uuid
);

create unique index bill_categories_name_key on public.bill_categories (lower(name));

-- ---------------------------------------------------------------------------
-- bill_types
-- ---------------------------------------------------------------------------
create table public.bill_types (
  id                       uuid primary key default gen_random_uuid(),
  category_id              uuid not null references public.bill_categories (id),
  name                     text not null check (length(btrim(name)) between 2 and 80),
  requires_site            boolean not null default false,
  grow_smart_requirement   public.gs_requirement not null default 'optional',
  party_kind               public.party_kind not null default 'none',
  default_settlement_mode  public.settlement_mode,
  is_attendance            boolean not null default false,
  is_active                boolean not null default true,
  created_at               timestamptz not null default now(),
  created_by               uuid,
  updated_at               timestamptz not null default now(),
  updated_by               uuid
);

create unique index bill_types_name_key on public.bill_types (category_id, lower(name));
create index bill_types_category_idx on public.bill_types (category_id);
-- Exactly one active "Monthly Labor Attendance Sheet" type.
create unique index bill_types_one_attendance_type
  on public.bill_types (is_attendance) where is_attendance and is_active;

comment on column public.bill_types.is_attendance is
  'System flag: the bill type used by the Labor Attendance tracker.';

-- ---------------------------------------------------------------------------
-- staff — engineers and office staff
-- ---------------------------------------------------------------------------
create table public.staff (
  id           uuid primary key default gen_random_uuid(),
  employee_id  text not null check (employee_id = upper(btrim(employee_id)) and length(employee_id) between 2 and 20),
  name         text not null check (length(btrim(name)) between 2 and 100),
  role         public.staff_role not null,
  phone        text check (phone ~ '^[6-9][0-9]{9}$'),
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  created_by   uuid,
  updated_at   timestamptz not null default now(),
  updated_by   uuid
);

create unique index staff_employee_id_key on public.staff (employee_id);

-- ---------------------------------------------------------------------------
-- sites — sites / projects
-- ---------------------------------------------------------------------------
create table public.sites (
  id                   uuid primary key default gen_random_uuid(),
  name                 text not null check (length(btrim(name)) between 2 and 120),
  client_name          text not null check (length(btrim(client_name)) between 2 and 120),
  location             text,
  project_engineer_id  uuid references public.staff (id),
  status               public.site_status not null default 'active',
  is_active            boolean not null default true,
  created_at           timestamptz not null default now(),
  created_by           uuid,
  updated_at           timestamptz not null default now(),
  updated_by           uuid
);

create unique index sites_name_key on public.sites (lower(name));
create index sites_project_engineer_idx on public.sites (project_engineer_id);

-- ---------------------------------------------------------------------------
-- contractors — contractors / vendors
-- ---------------------------------------------------------------------------
create table public.contractors (
  id                 uuid primary key default gen_random_uuid(),
  name               text not null check (length(btrim(name)) between 2 and 120),
  contact_person     text,
  phone              text check (phone ~ '^[0-9+ -]{6,15}$'),
  gstin              text check (gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'),
  credit_terms_days  int check (credit_terms_days between 0 and 365),
  is_active          boolean not null default true,
  created_at         timestamptz not null default now(),
  created_by         uuid,
  updated_at         timestamptz not null default now(),
  updated_by         uuid
);

create unique index contractors_name_key on public.contractors (lower(name));

-- ---------------------------------------------------------------------------
-- drivers
-- ---------------------------------------------------------------------------
create table public.drivers (
  id               uuid primary key default gen_random_uuid(),
  name             text not null check (length(btrim(name)) between 2 and 100),
  phone            text check (phone ~ '^[6-9][0-9]{9}$'),
  vehicle_number   text check (vehicle_number ~ '^[A-Z0-9]{6,12}$'),
  settlement_type  public.driver_settlement_type not null,
  rate_amount      numeric(12, 2) check (rate_amount >= 0),
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  created_by       uuid,
  updated_at       timestamptz not null default now(),
  updated_by       uuid
);

-- ---------------------------------------------------------------------------
-- Audit triggers on master tables
-- ---------------------------------------------------------------------------
create trigger trg_bill_categories_z_audit before insert or update on public.bill_categories
  for each row execute function public.set_audit_fields();
create trigger trg_bill_types_z_audit before insert or update on public.bill_types
  for each row execute function public.set_audit_fields();
create trigger trg_staff_z_audit before insert or update on public.staff
  for each row execute function public.set_audit_fields();
create trigger trg_sites_z_audit before insert or update on public.sites
  for each row execute function public.set_audit_fields();
create trigger trg_contractors_z_audit before insert or update on public.contractors
  for each row execute function public.set_audit_fields();
create trigger trg_drivers_z_audit before insert or update on public.drivers
  for each row execute function public.set_audit_fields();
