-- =============================================================================
-- 0005 · Row Level Security and grants
-- See PLAN.md §1.7. RLS is the real enforcement; the UI only mirrors it.
-- Helpers are wrapped as (select fn()) so Postgres evaluates them once per
-- statement instead of once per row.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Enable RLS everywhere
-- ---------------------------------------------------------------------------
alter table public.profiles            enable row level security;
alter table public.bill_categories     enable row level security;
alter table public.bill_types          enable row level security;
alter table public.staff               enable row level security;
alter table public.sites               enable row level security;
alter table public.contractors         enable row level security;
alter table public.drivers             enable row level security;
alter table public.attachments         enable row level security;
alter table public.settlements         enable row level security;
alter table public.inward_counters     enable row level security;   -- no policies: trigger-only
alter table public.bills               enable row level security;
alter table public.bill_status_history enable row level security;
alter table public.attendance_sheets   enable row level security;

-- ---------------------------------------------------------------------------
-- Grants: nothing for anonymous visitors; signed-in users go through RLS.
-- ---------------------------------------------------------------------------
revoke all on all tables    in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke all on all functions in schema public from anon, public;

revoke all on public.inward_counters from authenticated;
revoke insert, update, delete on public.bill_status_history from authenticated;

grant execute on function public.is_active_user()          to authenticated;
grant execute on function public.is_admin()                to authenticated;
grant execute on function public.settle_bills(uuid[], date, text, text) to authenticated;
grant execute on function public.record_attendance_sheet(
  uuid, date, int, numeric, numeric, date, public.settlement_mode, uuid, text, uuid, text
) to authenticated;
grant execute on function public.attendance_tracker(date) to authenticated;

-- Objects created later by migrations should not be open to anon either.
alter default privileges in schema public revoke all on tables    from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke all on functions from anon, public;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create policy "profiles: read own or admin" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));

create policy "profiles: admin updates" on public.profiles
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- Master data: everyone active can read; admins write; no deletes
-- ---------------------------------------------------------------------------
create policy "bill_categories: read" on public.bill_categories
  for select to authenticated using ((select public.is_active_user()));
create policy "bill_categories: admin insert" on public.bill_categories
  for insert to authenticated with check ((select public.is_admin()));
create policy "bill_categories: admin update" on public.bill_categories
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "bill_types: read" on public.bill_types
  for select to authenticated using ((select public.is_active_user()));
-- Clerks may quick-add ordinary bill types from the inward form (decision #2).
create policy "bill_types: insert" on public.bill_types
  for insert to authenticated
  with check ((select public.is_admin())
              or ((select public.is_active_user()) and not is_attendance));
create policy "bill_types: admin update" on public.bill_types
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "staff: read" on public.staff
  for select to authenticated using ((select public.is_active_user()));
create policy "staff: admin insert" on public.staff
  for insert to authenticated with check ((select public.is_admin()));
create policy "staff: admin update" on public.staff
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "sites: read" on public.sites
  for select to authenticated using ((select public.is_active_user()));
create policy "sites: admin insert" on public.sites
  for insert to authenticated with check ((select public.is_admin()));
create policy "sites: admin update" on public.sites
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "contractors: read" on public.contractors
  for select to authenticated using ((select public.is_active_user()));
create policy "contractors: admin insert" on public.contractors
  for insert to authenticated with check ((select public.is_admin()));
create policy "contractors: admin update" on public.contractors
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "drivers: read" on public.drivers
  for select to authenticated using ((select public.is_active_user()));
create policy "drivers: admin insert" on public.drivers
  for insert to authenticated with check ((select public.is_admin()));
create policy "drivers: admin update" on public.drivers
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- attachments
-- ---------------------------------------------------------------------------
create policy "attachments: read" on public.attachments
  for select to authenticated using ((select public.is_active_user()));
create policy "attachments: insert" on public.attachments
  for insert to authenticated with check ((select public.is_active_user()));
create policy "attachments: delete" on public.attachments
  for delete to authenticated
  using (
    (select public.is_admin())
    or (
      (select public.is_active_user())
      and created_by = (select auth.uid())
      and not exists (select 1 from public.bills b where b.attachment_id = attachments.id)
    )
  );

-- ---------------------------------------------------------------------------
-- bills (field- and status-level limits live in enforce_bill_workflow)
-- ---------------------------------------------------------------------------
create policy "bills: read" on public.bills
  for select to authenticated using ((select public.is_active_user()));
create policy "bills: insert" on public.bills
  for insert to authenticated with check ((select public.is_active_user()));
create policy "bills: update" on public.bills
  for update to authenticated
  using ((select public.is_active_user()))
  with check ((select public.is_active_user()));
-- Settled bills are never deleted. Clerks may delete only early-stage bills.
create policy "bills: delete" on public.bills
  for delete to authenticated
  using (
    status <> 'settled'
    and (
      (select public.is_admin())
      or ((select public.is_active_user()) and status in ('inwarded', 'matched_grow_smart'))
    )
  );

-- ---------------------------------------------------------------------------
-- bill_status_history — read-only
-- ---------------------------------------------------------------------------
create policy "bill_status_history: read" on public.bill_status_history
  for select to authenticated using ((select public.is_active_user()));

-- ---------------------------------------------------------------------------
-- attendance_sheets — editable while the linked bill is still early-stage
-- (or by an admin); deleted together with its bill.
-- ---------------------------------------------------------------------------
create policy "attendance_sheets: read" on public.attendance_sheets
  for select to authenticated using ((select public.is_active_user()));
create policy "attendance_sheets: insert" on public.attendance_sheets
  for insert to authenticated with check ((select public.is_active_user()));
create policy "attendance_sheets: update" on public.attendance_sheets
  for update to authenticated
  using (
    (select public.is_admin())
    or ((select public.is_active_user()) and exists (
          select 1 from public.bills b
          where b.id = attendance_sheets.bill_id
            and b.status in ('inwarded', 'matched_grow_smart')))
  )
  with check ((select public.is_active_user()));

-- ---------------------------------------------------------------------------
-- settlements — created via settle_bills() by admins; never deleted
-- ---------------------------------------------------------------------------
create policy "settlements: read" on public.settlements
  for select to authenticated using ((select public.is_active_user()));
create policy "settlements: admin insert" on public.settlements
  for insert to authenticated with check ((select public.is_admin()));
create policy "settlements: admin update" on public.settlements
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
