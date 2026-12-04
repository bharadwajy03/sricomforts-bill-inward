-- =============================================================================
-- 0003 · Role helpers, triggers and RPC functions
-- See PLAN.md §1.5
--
-- Convention: when auth.uid() is null the statement is running as a system
-- role (migrations, seed, service role), not as a portal user. Role checks
-- in triggers are skipped for system statements; portal users always have
-- auth.uid() set and are additionally restricted by RLS (migration 0005).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Role helpers (used by triggers and RLS policies)
-- ---------------------------------------------------------------------------
create function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.is_active
  );
$$;

create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.is_active and p.role = 'admin'
  );
$$;

-- ---------------------------------------------------------------------------
-- Profiles: auto-create on sign-up; protect the last admin
-- ---------------------------------------------------------------------------
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1), ''),
    -- app_metadata can only be set with the service role, so this is safe.
    case when new.raw_app_meta_data ->> 'role' = 'admin' then 'admin'::public.app_role
         else 'clerk'::public.app_role end
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.protect_profiles()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.id := old.id;
  new.created_at := old.created_at;
  new.updated_at := now();

  -- Never leave the portal without an active admin.
  if old.role = 'admin' and old.is_active
     and (new.role <> 'admin' or not new.is_active)
     and not exists (
       select 1 from public.profiles p
       where p.id <> old.id and p.role = 'admin' and p.is_active
     ) then
    raise exception 'At least one active admin is required.'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger trg_profiles_protect
  before update on public.profiles
  for each row execute function public.protect_profiles();

-- ---------------------------------------------------------------------------
-- Inward number: SC-INW-{calendar year}-{0001}, restarting every 1 January.
-- The upsert locks the counter row, so concurrent saves never collide.
-- ---------------------------------------------------------------------------
create function public.assign_inward_no()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_year int;
  v_no   int;
begin
  new.inward_at := coalesce(new.inward_at, now());
  v_year := extract(year from (new.inward_at at time zone 'Asia/Kolkata'))::int;

  insert into public.inward_counters as c (year, last_no)
  values (v_year, 1)
  on conflict (year) do update set last_no = c.last_no + 1
  returning c.last_no into v_no;

  new.inward_no := format(
    'SC-INW-%s-%s',
    v_year,
    case when v_no < 10000 then lpad(v_no::text, 4, '0') else v_no::text end
  );
  return new;
end;
$$;

create trigger trg_bills_a_assign_inward_no
  before insert on public.bills
  for each row execute function public.assign_inward_no();

-- ---------------------------------------------------------------------------
-- Bill validation driven by the bill type (site / Grow Smart / party rules)
-- ---------------------------------------------------------------------------
create function public.validate_bill()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  bt          public.bill_types%rowtype;
  v_type_chg  boolean := tg_op = 'INSERT' or new.bill_type_id is distinct from old.bill_type_id;
begin
  if tg_op = 'UPDATE' then
    new.inward_no := old.inward_no;                -- immutable
  end if;

  -- Normalise free-text fields.
  new.grow_smart_no     := nullif(upper(btrim(new.grow_smart_no)), '');
  new.bill_no           := nullif(btrim(new.bill_no), '');
  new.party_name        := nullif(btrim(new.party_name), '');
  new.remarks           := nullif(btrim(new.remarks), '');
  new.payment_reference := nullif(btrim(new.payment_reference), '');

  select * into bt from public.bill_types where id = new.bill_type_id;
  if not found then
    raise exception 'Unknown bill type.' using errcode = 'P0001';
  end if;
  if v_type_chg and not bt.is_active then
    raise exception 'Bill type "%" is deactivated.', bt.name using errcode = 'P0001';
  end if;

  -- Site rules
  if bt.requires_site and new.applicable_to <> 'site' then
    raise exception '"%" bills must be linked to a site.', bt.name using errcode = 'P0001';
  end if;
  if new.site_id is not null
     and (tg_op = 'INSERT' or new.site_id is distinct from old.site_id)
     and not exists (select 1 from public.sites s
                     where s.id = new.site_id and s.is_active and s.status = 'active') then
    raise exception 'The selected site is not active.' using errcode = 'P0001';
  end if;

  -- Grow Smart rule
  if bt.grow_smart_requirement = 'mandatory' and new.grow_smart_no is null then
    raise exception 'A Grow Smart Unique Number is mandatory for "%" bills.', bt.name using errcode = 'P0001';
  end if;

  -- Party rules: exactly the party column that matches the bill type.
  case bt.party_kind
    when 'staff' then
      if new.staff_id is null or new.contractor_id is not null or new.driver_id is not null then
        raise exception 'Select the engineer / staff member who submitted this bill.' using errcode = 'P0001';
      end if;
      new.party_name := null;
    when 'contractor' then
      if new.contractor_id is null or new.staff_id is not null or new.driver_id is not null then
        raise exception 'Select the contractor for this bill.' using errcode = 'P0001';
      end if;
      new.party_name := null;
    when 'driver' then
      if new.driver_id is null or new.staff_id is not null or new.contractor_id is not null then
        raise exception 'Select the driver for this bill.' using errcode = 'P0001';
      end if;
      new.party_name := null;
    when 'utility' then
      if new.party_name is null or num_nonnulls(new.staff_id, new.contractor_id, new.driver_id) > 0 then
        raise exception 'Enter the utility provider / vendor name.' using errcode = 'P0001';
      end if;
    else -- 'none'
      if num_nonnulls(new.staff_id, new.contractor_id, new.driver_id) > 0 then
        raise exception '"%" bills do not take a submitting party.', bt.name using errcode = 'P0001';
      end if;
  end case;

  -- Newly referenced parties must be active.
  if new.staff_id is not null and (tg_op = 'INSERT' or new.staff_id is distinct from old.staff_id)
     and not exists (select 1 from public.staff x where x.id = new.staff_id and x.is_active) then
    raise exception 'The selected staff member is deactivated.' using errcode = 'P0001';
  end if;
  if new.contractor_id is not null and (tg_op = 'INSERT' or new.contractor_id is distinct from old.contractor_id)
     and not exists (select 1 from public.contractors x where x.id = new.contractor_id and x.is_active) then
    raise exception 'The selected contractor is deactivated.' using errcode = 'P0001';
  end if;
  if new.driver_id is not null and (tg_op = 'INSERT' or new.driver_id is distinct from old.driver_id)
     and not exists (select 1 from public.drivers x where x.id = new.driver_id and x.is_active) then
    raise exception 'The selected driver is deactivated.' using errcode = 'P0001';
  end if;

  -- Dates
  if new.bill_date > (new.inward_at at time zone 'Asia/Kolkata')::date then
    raise exception 'Bill date cannot be after the inward date.' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

create trigger trg_bills_b_validate
  before insert or update on public.bills
  for each row execute function public.validate_bill();

-- ---------------------------------------------------------------------------
-- Workflow: who may set which status; stamps matched_*/approved_*.
--   Clerk : inwarded <-> matched_grow_smart only, and cannot edit a bill
--           once it is approved_for_payment or settled.
--   Admin : any transition. Moving to settled requires settled_on and
--           payment_reference (table check constraint).
-- ---------------------------------------------------------------------------
create function public.enforce_bill_workflow()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_system boolean := auth.uid() is null;
  v_admin  boolean := v_system or public.is_admin();
  v_rank   int;
begin
  if tg_op = 'UPDATE' then
    if not v_admin and old.status in ('approved_for_payment', 'settled') then
      raise exception 'Bill % is % and can only be changed by an admin.',
        old.inward_no, replace(old.status::text, '_', ' ')
        using errcode = '42501';
    end if;
  end if;

  if not v_admin and new.status not in ('inwarded', 'matched_grow_smart') then
    raise exception 'Only an admin can approve or settle bills.' using errcode = '42501';
  end if;

  -- Settlement fields only exist on settled bills.
  if new.status <> 'settled' then
    new.settled_on := null;
    new.payment_reference := null;
    new.settlement_id := null;
  end if;

  -- Stamps follow the status: entering a stage sets them, leaving clears them.
  v_rank := case new.status
              when 'inwarded' then 0
              when 'matched_grow_smart' then 1
              when 'approved_for_payment' then 2
              else 3 end;

  if new.status = 'matched_grow_smart' and new.grow_smart_no is null then
    raise exception 'Enter the Grow Smart Unique Number before marking the bill as matched.'
      using errcode = 'P0001';
  end if;

  if tg_op = 'INSERT' or new.status is distinct from old.status then
    -- Portal users always get server time; system statements (seed) may supply their own.
    if v_rank >= 1 and (tg_op = 'INSERT' or old.matched_at is null) then
      new.matched_at := case when v_system then coalesce(new.matched_at, now()) else now() end;
      new.matched_by := case when v_system then new.matched_by else auth.uid() end;
    elsif v_rank >= 1 then
      new.matched_at := old.matched_at; new.matched_by := old.matched_by;
    end if;
    if v_rank >= 2 and (tg_op = 'INSERT' or old.approved_at is null) then
      new.approved_at := case when v_system then coalesce(new.approved_at, now()) else now() end;
      new.approved_by := case when v_system then new.approved_by else auth.uid() end;
    elsif v_rank >= 2 then
      new.approved_at := old.approved_at; new.approved_by := old.approved_by;
    end if;
  elsif tg_op = 'UPDATE' then
    -- Status unchanged: stamps are not editable.
    new.matched_at := old.matched_at;   new.matched_by := old.matched_by;
    new.approved_at := old.approved_at; new.approved_by := old.approved_by;
  end if;

  if v_rank < 2 then new.approved_at := null; new.approved_by := null; end if;
  if v_rank < 1 then new.matched_at := null;  new.matched_by := null;  end if;

  return new;
end;
$$;

create trigger trg_bills_c_workflow
  before insert or update on public.bills
  for each row execute function public.enforce_bill_workflow();

-- ---------------------------------------------------------------------------
-- Status history
-- ---------------------------------------------------------------------------
create function public.log_bill_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.bill_status_history (bill_id, from_status, to_status, changed_by, note)
    values (
      new.id,
      case when tg_op = 'UPDATE' then old.status end,
      new.status,
      auth.uid(),
      case when new.status = 'settled' then 'Ref: ' || new.payment_reference end
    );
  end if;
  return null;
end;
$$;

create trigger trg_bills_log_status
  after insert or update of status on public.bills
  for each row execute function public.log_bill_status();

-- ---------------------------------------------------------------------------
-- settle_bills — Credit Ledger "Mark as Settled" for one contractor/driver.
-- Runs with the caller's rights (RLS applies); admin only.
-- ---------------------------------------------------------------------------
create function public.settle_bills(
  p_bill_ids   uuid[],
  p_paid_on    date,
  p_reference  text,
  p_notes      text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_ids         uuid[];
  v_found       int;
  v_settled     int;
  v_no_party    int;
  v_parties     int;
  v_contractor  uuid;
  v_driver      uuid;
  v_id          uuid;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can settle bills.' using errcode = '42501';
  end if;

  v_ids := array(select distinct unnest(p_bill_ids));
  if coalesce(cardinality(v_ids), 0) = 0 then
    raise exception 'Select at least one bill to settle.' using errcode = 'P0001';
  end if;
  if nullif(btrim(p_reference), '') is null then
    raise exception 'Payment reference is required.' using errcode = 'P0001';
  end if;
  if p_paid_on is null or p_paid_on > (now() at time zone 'Asia/Kolkata')::date then
    raise exception 'Payment date is required and cannot be in the future.' using errcode = 'P0001';
  end if;

  -- Lock the bills so two admins cannot settle the same bill twice.
  perform 1 from public.bills where id = any (v_ids) for update;

  select count(*),
         count(*) filter (where status = 'settled'),
         count(*) filter (where contractor_id is null and driver_id is null),
         count(distinct coalesce(contractor_id, driver_id)),
         (array_agg(distinct contractor_id) filter (where contractor_id is not null))[1],
         (array_agg(distinct driver_id) filter (where driver_id is not null))[1]
    into v_found, v_settled, v_no_party, v_parties, v_contractor, v_driver
    from public.bills
   where id = any (v_ids);

  if v_found <> cardinality(v_ids) then
    raise exception 'Some selected bills were not found.' using errcode = 'P0001';
  end if;
  if v_settled > 0 then
    raise exception 'Some selected bills are already settled.' using errcode = 'P0001';
  end if;
  if v_no_party > 0 or v_parties <> 1 then
    raise exception 'All selected bills must belong to one contractor or one driver.' using errcode = 'P0001';
  end if;

  insert into public.settlements (contractor_id, driver_id, paid_on, payment_reference, notes)
  values (v_contractor, v_driver, p_paid_on, btrim(p_reference), nullif(btrim(p_notes), ''))
  returning id into v_id;

  update public.bills
     set status = 'settled',
         settled_on = p_paid_on,
         payment_reference = btrim(p_reference),
         settlement_id = v_id
   where id = any (v_ids);

  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- record_attendance_sheet — Labor Attendance "Record sheet": creates the
-- attendance bill and the attendance_sheets row in one transaction.
-- ---------------------------------------------------------------------------
create function public.record_attendance_sheet(
  p_site_id          uuid,
  p_period_month     date,
  p_helpers_count    int,
  p_man_days         numeric,
  p_amount           numeric,
  p_bill_date        date,
  p_settlement_mode  public.settlement_mode default 'monthly_settlement',
  p_submitted_by     uuid default null,
  p_grow_smart_no    text default null,
  p_attachment_id    uuid default null,
  p_remarks          text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_type_id   uuid;
  v_month     date := date_trunc('month', p_period_month)::date;
  v_engineer  uuid;
  v_staff     uuid;
  v_bill_id   uuid;
begin
  if not public.is_active_user() then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;

  select id into v_type_id from public.bill_types where is_attendance and is_active;
  if v_type_id is null then
    raise exception 'No active "Labor Attendance Sheet" bill type is configured.' using errcode = 'P0001';
  end if;

  select project_engineer_id into v_engineer from public.sites where id = p_site_id;
  if not found then
    raise exception 'Unknown site.' using errcode = 'P0001';
  end if;
  v_staff := coalesce(p_submitted_by, v_engineer);
  if v_staff is null then
    raise exception 'This site has no project engineer; choose who submitted the sheet.' using errcode = 'P0001';
  end if;

  if exists (select 1 from public.attendance_sheets where site_id = p_site_id and period_month = v_month) then
    raise exception 'An attendance sheet for this site and month is already recorded.' using errcode = 'P0001';
  end if;

  insert into public.bills (bill_type_id, applicable_to, site_id, staff_id, grow_smart_no,
                            bill_date, amount, settlement_mode, attachment_id, remarks)
  values (v_type_id, 'site', p_site_id, v_staff, p_grow_smart_no,
          p_bill_date, p_amount, p_settlement_mode, p_attachment_id, p_remarks)
  returning id into v_bill_id;

  insert into public.attendance_sheets (site_id, period_month, project_engineer_id,
                                        helpers_count, man_days, bill_id)
  values (p_site_id, v_month, v_engineer, p_helpers_count, p_man_days, v_bill_id);

  return v_bill_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- attendance_tracker — month checklist: every active site (plus any site
-- that already has a sheet that month) with Pending/Received details.
-- ---------------------------------------------------------------------------
create function public.attendance_tracker(p_month date)
returns table (
  site_id               uuid,
  site_name             text,
  client_name           text,
  project_engineer_id   uuid,
  project_engineer_name text,
  received              boolean,
  attendance_id         uuid,
  helpers_count         int,
  man_days              numeric,
  bill_id               uuid,
  inward_no             text,
  inward_at             timestamptz,
  amount                numeric,
  bill_status           public.bill_status,
  attachment_path       text
)
language sql
stable
security invoker
set search_path = ''
as $$
  select s.id,
         s.name,
         s.client_name,
         coalesce(a.project_engineer_id, s.project_engineer_id),
         st.name,
         a.id is not null,
         a.id,
         a.helpers_count,
         a.man_days,
         b.id,
         b.inward_no,
         b.inward_at,
         b.amount,
         b.status,
         att.storage_path
    from public.sites s
    left join public.attendance_sheets a
           on a.site_id = s.id and a.period_month = date_trunc('month', p_month)::date
    left join public.staff st on st.id = coalesce(a.project_engineer_id, s.project_engineer_id)
    left join public.bills b on b.id = a.bill_id
    left join public.attachments att on att.id = b.attachment_id
   where (s.is_active and s.status = 'active') or a.id is not null
   order by s.name;
$$;
