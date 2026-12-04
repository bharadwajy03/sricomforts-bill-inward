-- =============================================================================
-- 0008 · Clerks maintain master data (decision #8, 05/12/2026)
-- The inward clerk adds every bill and the bill types, sites, staff,
-- contractors and drivers those bills need. Any active user may now insert
-- and update master data. Still admin-only: user logins (profiles),
-- approving/settling bills and settlements. Nothing is ever deleted —
-- rows are deactivated instead.
-- =============================================================================

drop policy "bill_categories: admin insert" on public.bill_categories;
drop policy "bill_categories: admin update" on public.bill_categories;
drop policy "bill_types: insert"            on public.bill_types;
drop policy "bill_types: admin update"      on public.bill_types;
drop policy "staff: admin insert"           on public.staff;
drop policy "staff: admin update"           on public.staff;
drop policy "sites: admin insert"           on public.sites;
drop policy "sites: admin update"           on public.sites;
drop policy "contractors: admin insert"     on public.contractors;
drop policy "contractors: admin update"     on public.contractors;
drop policy "drivers: admin insert"         on public.drivers;
drop policy "drivers: admin update"         on public.drivers;

create policy "bill_categories: insert" on public.bill_categories
  for insert to authenticated with check ((select public.is_active_user()));
create policy "bill_categories: update" on public.bill_categories
  for update to authenticated
  using ((select public.is_active_user())) with check ((select public.is_active_user()));

create policy "bill_types: insert" on public.bill_types
  for insert to authenticated with check ((select public.is_active_user()));
create policy "bill_types: update" on public.bill_types
  for update to authenticated
  using ((select public.is_active_user())) with check ((select public.is_active_user()));

create policy "staff: insert" on public.staff
  for insert to authenticated with check ((select public.is_active_user()));
create policy "staff: update" on public.staff
  for update to authenticated
  using ((select public.is_active_user())) with check ((select public.is_active_user()));

create policy "sites: insert" on public.sites
  for insert to authenticated with check ((select public.is_active_user()));
create policy "sites: update" on public.sites
  for update to authenticated
  using ((select public.is_active_user())) with check ((select public.is_active_user()));

create policy "contractors: insert" on public.contractors
  for insert to authenticated with check ((select public.is_active_user()));
create policy "contractors: update" on public.contractors
  for update to authenticated
  using ((select public.is_active_user())) with check ((select public.is_active_user()));

create policy "drivers: insert" on public.drivers
  for insert to authenticated with check ((select public.is_active_user()));
create policy "drivers: update" on public.drivers
  for update to authenticated
  using ((select public.is_active_user())) with check ((select public.is_active_user()));
