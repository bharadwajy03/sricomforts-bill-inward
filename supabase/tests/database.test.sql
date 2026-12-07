-- =============================================================================
-- Database tests (pgTAP): roles, RLS, workflow and business rules.
-- Run with:  npx supabase test db      (requires the seeded local database)
-- Everything runs inside a transaction and is rolled back.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
-- current_date must be India's date, like the portal (UTC is 5½ hours behind).
set local timezone = 'Asia/Kolkata';

select plan(66);

-- ---------------------------------------------------------------------------
-- Test users (profile rows are created by the on_auth_user_created trigger)
-- ---------------------------------------------------------------------------
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('aaaaaaaa-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'admin.test@example.test', '{"role":"admin"}', '{"full_name":"Test Admin"}', now(), now()),
  ('aaaaaaaa-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'clerk.test@example.test', '{}', '{"full_name":"Test Clerk"}', now(), now()),
  ('aaaaaaaa-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'former.test@example.test', '{}', '{}', now(), now());

-- New accounts start inactive (migration 0018); the admin paths switch them on.
select is((select bool_or(is_active) from public.profiles where email like '%.test@example.test'), false,
  'A new account (e.g. a self-sign-up) starts inactive');
update public.profiles set is_active = true
 where id in ('aaaaaaaa-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000002');
-- Make the test admin the only active admin (other local logins may exist; rolled back at the end).
update public.profiles set is_active = false
 where role = 'admin' and id <> 'aaaaaaaa-0000-4000-8000-000000000001';

-- Current inward counter (other local runs may have used numbers already).
create temp table _counter as
  select coalesce(max(last_no), 0) as last_no from public.inward_counters
   where year = extract(year from now() at time zone 'Asia/Kolkata');
grant select on _counter to authenticated;

select is(
  (select string_agg(role::text, ',' order by email) from public.profiles where email like '%.test@example.test'),
  'admin,clerk,clerk',
  'Sign-up trigger creates profiles; admin role only via app_metadata'
);

-- ===========================================================================
-- As the CLERK
-- ===========================================================================
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';

select lives_ok($$
  insert into public.bills (id, bill_type_id, applicable_to, site_id, staff_id, grow_smart_no, bill_date, amount, settlement_mode)
  values ('99999999-0000-4000-8000-000000000001', '22222222-0000-4000-8000-000000000006', 'site',
          '44444444-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000003',
          '  gs-2026-9001 ', current_date, 2500, 'engineer_reimbursement')
$$, 'Clerk can inward a petrol bill');

select is(
  (select inward_no from public.bills where id = '99999999-0000-4000-8000-000000000001'),
  format('SC-INW-%s-%s', extract(year from now() at time zone 'Asia/Kolkata'),
         lpad(((select last_no from _counter) + 1)::text, 4, '0')),
  'Inward number is assigned automatically and continues the sequence'
);

select is(
  (select grow_smart_no from public.bills where id = '99999999-0000-4000-8000-000000000001'),
  'GS-2026-9001',
  'Grow Smart number is trimmed and upper-cased'
);

select is(
  (select created_by from public.bills where id = '99999999-0000-4000-8000-000000000001'),
  'aaaaaaaa-0000-4000-8000-000000000002'::uuid,
  'created_by is taken from the session'
);

select throws_ok($$
  insert into public.bills (bill_type_id, applicable_to, site_id, staff_id, grow_smart_no, bill_date, amount, settlement_mode)
  values ('22222222-0000-4000-8000-000000000006', 'site', '44444444-0000-4000-8000-000000000002',
          '33333333-0000-4000-8000-000000000004', 'GS-2026-8841', current_date, 900, 'engineer_reimbursement')
$$, '23505', null, 'Duplicate Grow Smart number is rejected unless marked as split');

select lives_ok($$
  insert into public.bills (bill_type_id, applicable_to, site_id, staff_id, grow_smart_no, is_split, bill_date, amount, settlement_mode)
  values ('22222222-0000-4000-8000-000000000007', 'site', '44444444-0000-4000-8000-000000000002',
          '33333333-0000-4000-8000-000000000002', 'GS-2026-8851', true, current_date, 1200, 'engineer_reimbursement')
$$, 'A third split bill may reuse a split Grow Smart number');

select throws_ok($$
  insert into public.bills (bill_type_id, applicable_to, site_id, staff_id, bill_date, amount, settlement_mode)
  values ('22222222-0000-4000-8000-000000000006', 'site', '44444444-0000-4000-8000-000000000001',
          '33333333-0000-4000-8000-000000000003', current_date, 500, 'engineer_reimbursement')
$$, 'P0001', 'A Grow Smart Unique Number is mandatory for "Petrol/Fuel Bill" bills.',
   'Mandatory Grow Smart number is enforced');

select throws_ok($$
  insert into public.bills (bill_type_id, applicable_to, staff_id, grow_smart_no, bill_date, amount, settlement_mode)
  values ('22222222-0000-4000-8000-000000000006', 'office', '33333333-0000-4000-8000-000000000003',
          'GS-2026-9002', current_date, 500, 'engineer_reimbursement')
$$, 'P0001', '"Petrol/Fuel Bill" bills must be linked to a site.', 'Site requirement is enforced');

select throws_ok($$
  insert into public.bills (bill_type_id, applicable_to, site_id, driver_id, grow_smart_no, bill_date, amount, settlement_mode)
  values ('22222222-0000-4000-8000-000000000006', 'site', '44444444-0000-4000-8000-000000000001',
          '66666666-0000-4000-8000-000000000001', 'GS-2026-9003', current_date, 500, 'engineer_reimbursement')
$$, 'P0001', 'Select the engineer / staff member who submitted this bill.', 'Party must match the bill type');

select throws_ok($$
  insert into public.bills (bill_type_id, applicable_to, party_name, bill_date, amount, settlement_mode)
  values ('22222222-0000-4000-8000-000000000005', 'office', 'Courier Co', current_date + 2, 100, 'office_cash_upi')
$$, 'P0001', 'Bill date cannot be after the inward date.', 'Future bill dates are rejected');

select throws_ok($$
  update public.bills set status = 'matched_grow_smart' where id = '88888888-0000-4000-8000-000000000009'
$$, 'P0001', 'Enter the Grow Smart Unique Number before marking the bill as matched.',
   'Cannot mark a bill without a Grow Smart number as matched');

select lives_ok($$
  update public.bills set status = 'matched_grow_smart' where id = '99999999-0000-4000-8000-000000000001'
$$, 'Clerk can mark a bill as Matched in Grow Smart');

select throws_ok($$
  update public.bills set status = 'approved_for_payment' where id = '99999999-0000-4000-8000-000000000001'
$$, '42501', 'Only an admin can approve or settle bills.', 'Clerk cannot approve');

select throws_ok($$
  update public.bills set remarks = 'edited' where id = '88888888-0000-4000-8000-000000000003'
$$, '42501', null, 'Clerk cannot edit an approved bill');

delete from public.bills where id = '88888888-0000-4000-8000-000000000001';
select ok(
  exists (select 1 from public.bills where id = '88888888-0000-4000-8000-000000000001'),
  'Clerk cannot delete a settled bill'
);

delete from public.bills where id = '88888888-0000-4000-8000-000000000018';
select ok(
  not exists (select 1 from public.bills where id = '88888888-0000-4000-8000-000000000018'),
  'Clerk can delete an inwarded bill'
);

select lives_ok($$
  insert into public.staff (employee_id, name, role) values ('SC-EMP-999', 'New Engineer', 'site_engineer')
$$, 'Clerk can add master data (staff)');

select lives_ok($$
  insert into public.bill_types (category_id, name, party_kind) values ('11111111-0000-4000-8000-000000000001', 'Tea & Snacks Bill', 'utility')
$$, 'Clerk can add a bill type');

select lives_ok($$
  update public.sites set is_active = false where id = '44444444-0000-4000-8000-000000000003'
$$, 'Clerk can edit / deactivate a site');

select lives_ok($$
  update public.bill_types set is_active = false where name = 'Labour Attendance'
$$, 'Labour Attendance is an ordinary bill type a clerk can change');

-- Filtered by RLS (0 rows); verified in the admin section below.
update public.profiles set full_name = 'Hacked' where id = 'aaaaaaaa-0000-4000-8000-000000000001';

select throws_ok($$
  select public.settle_bills(array['88888888-0000-4000-8000-000000000006'::uuid], current_date, 'UTR-X')
$$, '42501', 'Only an admin can settle bills.', 'Clerk cannot settle bills');

select throws_ok($$
  select public.undo_settlement('77777777-0000-4000-8000-000000000001')
$$, '42501', 'Only an admin can undo a settlement.', 'Clerk cannot undo a settlement');

select throws_ok($$
  select public.admin_create_user('sneaky', 'Sneaky Admin', 'admin')
$$, '42501', 'Only an admin can add users.', 'Clerk cannot create logins');

select throws_ok($$
  select public.admin_reset_password('aaaaaaaa-0000-4000-8000-000000000001')
$$, '42501', 'Only an admin can reset passwords.', 'Clerk cannot reset passwords');

select throws_ok($$
  insert into public.bills (bill_type_id, applicable_to, party_name, bill_date, amount, settlement_mode, inward_at)
  values ('22222222-0000-4000-8000-000000000005', 'office', 'Courier Co', current_date, 100, 'office_cash_upi', now() + interval '1 day')
$$, 'P0001', 'Inward date and time cannot be in the future.', 'Inward time cannot be in the future');

select throws_ok($$
  insert into public.bills (bill_type_id, applicable_to, party_name, bill_date, amount, settlement_mode, inward_at)
  values ('22222222-0000-4000-8000-000000000005', 'office', 'Courier Co', current_date - 60, 100, 'office_cash_upi', now() - interval '40 days')
$$, 'P0001', 'Inward date can be at most 31 days back. Ask an admin to enter older bills.', 'Clerks can backdate at most 31 days');

update public.bills set inward_at = now() - interval '3 days' where id = '99999999-0000-4000-8000-000000000001';
select ok(
  (select inward_at > now() - interval '1 hour' from public.bills where id = '99999999-0000-4000-8000-000000000001'),
  'Inward time is fixed once saved'
);

select is(
  (select full_name from public.user_display_names(array['aaaaaaaa-0000-4000-8000-000000000001'::uuid])),
  'Test Admin',
  'Clerks can see other users'' display names (only)'
);

select throws_ok($$ select * from public.inward_counters $$, '42501', null, 'Counters are not readable by users');

select is(
  (select count(*) from public.profiles),
  1::bigint,
  'Clerk sees only their own profile'
);

-- ===========================================================================
-- As the ADMIN
-- ===========================================================================
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';

select is(
  (select full_name from public.profiles where id = 'aaaaaaaa-0000-4000-8000-000000000001'),
  'Test Admin',
  'Clerk cannot manage user logins'
);

select lives_ok($$
  select public.settle_bills(array['88888888-0000-4000-8000-000000000006'::uuid], current_date, 'NEFT-UTR-TEST-1', 'test')
$$, 'Admin can settle a contractor bill');

select is(
  (select outstanding from public.v_party_ledger where party_id = '55555555-0000-4000-8000-000000000002'),
  0::numeric,
  'Ledger outstanding drops to zero after settlement'
);

select throws_ok($$
  select public.settle_bills(array['88888888-0000-4000-8000-000000000010'::uuid, '88888888-0000-4000-8000-000000000011'::uuid], current_date, 'UTR-MIX')
$$, 'P0001', 'All selected bills must belong to one contractor or one driver.', 'Cannot settle bills of different parties together');

select throws_ok($$
  select public.settle_bills(array['88888888-0000-4000-8000-000000000006'::uuid], current_date, 'UTR-AGAIN')
$$, 'P0001', 'Some selected bills are already settled.', 'Cannot settle a bill twice');

select is(
  (select public.undo_settlement(id) from public.settlements where payment_reference = 'NEFT-UTR-TEST-1'),
  1,
  'Admin can undo a settlement (one bill reopened)'
);
select is(
  (select status::text || ':' || coalesce(settled_on::text, '-') || ':' || coalesce(settlement_id::text, '-')
     from public.bills where id = '88888888-0000-4000-8000-000000000006'),
  'approved_for_payment:-:-',
  'Undone bill is back to Approved for Payment with the payment details cleared'
);
select is(
  (select row(bill_count, total_amount, reversed_at is not null)::text from public.v_settlements where payment_reference = 'NEFT-UTR-TEST-1'),
  '(0,0,t)',
  'The undone settlement stays in the history, marked reversed'
);
select throws_ok($$
  select public.undo_settlement(id) from public.settlements where payment_reference = 'NEFT-UTR-TEST-1'
$$, 'P0001', 'This settlement has already been undone.', 'A settlement cannot be undone twice');

select lives_ok($$
  select public.admin_create_user('  Pgtap.User ', 'PgTAP User', 'clerk')
$$, 'Admin can create a login');

select is(
  (select role::text || ':' || full_name || ':' || is_active from public.profiles where username = 'pgtap.user'),
  'clerk:PgTAP User:true',
  'Admin creates a login (username normalised, profile filled)'
);

select throws_ok($$
  select public.admin_create_user('pgtap.user', 'Again', 'clerk')
$$, '23505', null, 'Duplicate usernames are refused');

-- Default password: a new login starts on it (marked), changing it is optional.
select is((select must_change_password from public.profiles where username = 'pgtap.user'), true,
  'A new login is marked as using the default password');
select set_config('request.jwt.claims',
  (select json_build_object('sub', id, 'role', 'authenticated')::text from public.profiles where username = 'pgtap.user'), true);
select throws_ok($$ select public.change_own_password('wrong-one', 'Newpass2026x') $$,
  'P0001', 'Your current password is not correct.', 'Changing the password needs the current one');
select throws_ok($$ select public.change_own_password('123456', 'abc12') $$,
  'P0001', 'Password must be at least 6 characters.', 'A password needs at least 6 characters');
select lives_ok($$ select public.change_own_password('123456', 'simple') $$,
  'A simple password (no digits or capitals) is accepted');
select is((select must_change_password from public.profiles where id = auth.uid()), false,
  'After changing it the login is no longer marked as default');
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok($$ select public.admin_reset_password((select id from public.profiles where username = 'pgtap.user')) $$,
  'Admin resets a password to the default');
select is((select must_change_password from public.profiles where username = 'pgtap.user'), true,
  'A reset login is marked as using the default password again');

select throws_ok($$
  update public.profiles set role = 'clerk' where id = 'aaaaaaaa-0000-4000-8000-000000000001'
$$, 'P0001', 'At least one active admin is required.', 'The last admin cannot be demoted');

-- Inward Register search (security invoker: same rows as the view)
select is((select count(*) from public.search_bills()), (select count(*) from public.v_bill_register), 'Register search without filters returns every bill');
select results_eq(
  $$ select inward_no from public.search_bills(p_gs => '8851', p_site => 'office') order by inward_no $$,
  $$ select inward_no from public.v_bill_register where grow_smart_no like '%8851%' and applicable_to = 'office' order by inward_no $$,
  'Register search combines the Grow Smart and office filters'
);
select is((select count(*) from public.search_bills(p_q => '%_')), (select count(*) from public.v_bill_register), 'Wildcards typed into the search are ignored');
select is(
  (select row(bill_count, total_amount, unsettled_amount)::text from public.search_bills_totals(p_status => 'inwarded')),
  (select row(count(*), coalesce(sum(amount), 0), coalesce(sum(amount), 0))::text from public.v_bill_register where status = 'inwarded'),
  'Register totals match the filtered bills'
);

-- Dashboard: every figure agrees with its source
select is(
  (select row((d->>'bill_count')::bigint, (d->>'total_amount')::numeric)::text from public.dashboard_summary() d),
  (select row(bill_count, total_amount)::text from public.search_bills_totals()),
  'Dashboard total equals the register total'
);
select is(
  (select (select sum((t->>'total_amount')::numeric) from jsonb_array_elements(d->'by_type') t)
        = (select sum((t->>'total_amount')::numeric) from jsonb_array_elements(d->'by_site') t)
      and (select sum((t->>'total_amount')::numeric) from jsonb_array_elements(d->'by_site') t) = (d->>'total_amount')::numeric
     from public.dashboard_summary() d),
  true,
  'Bill-type and site breakdowns add up to the total'
);
select is(
  (select ((d->'dues'->>'contractors')::numeric + (d->'dues'->>'drivers')::numeric) from public.dashboard_summary() d),
  (select sum(outstanding) from public.v_party_ledger),
  'Dashboard dues equal the Credit Ledger outstanding'
);
select is(
  (select (d->'pending_gs'->>'bill_count')::bigint from public.dashboard_summary() d),
  (select count(*) from public.bills where status = 'inwarded'),
  'Waiting for Grow Smart match counts inwarded bills'
);
select is(
  (select (d->>'bill_count')::bigint from public.dashboard_summary(current_date + 1, current_date + 1) d),
  0::bigint,
  'A period with no bills shows zero'
);

-- ===========================================================================
-- Deactivated user and anonymous visitor
-- ===========================================================================
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-4000-8000-000000000003","role":"authenticated"}';
select is((select count(*) from public.bills), 0::bigint, 'Deactivated user sees no bills');
select is((select count(*) from public.search_bills()), 0::bigint, 'Deactivated user finds nothing in the register');
select is((select (d->>'bill_count')::int from public.dashboard_summary() d), 0, 'Deactivated user sees an empty dashboard');

reset role;
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok($$ select * from public.bills $$, '42501', null, 'Anonymous visitors have no access');
select throws_ok($$ select * from public.search_bills() $$, '42501', null, 'Anonymous visitors cannot search the register');

select * from finish();
rollback;
