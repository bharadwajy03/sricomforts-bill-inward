-- =============================================================================
-- Seed data for local development and testing (PRD §5, PLAN.md §1.10).
-- Runs automatically after migrations on `supabase db reset`.
-- All people, phone numbers, GSTINs and client names are fictional.
-- Dates are relative to "now" so the dashboard always shows recent activity.
-- Login users are NOT created here (see scripts/create-users.mjs).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Bill categories
-- ---------------------------------------------------------------------------
insert into public.bill_categories (id, name, sort_order) values
  ('11111111-0000-4000-8000-000000000001', 'Office Bills',              10),
  ('11111111-0000-4000-8000-000000000002', 'Site Engineer Bills',       20),
  ('11111111-0000-4000-8000-000000000003', 'Vendor & Logistics Bills',  30),
  ('11111111-0000-4000-8000-000000000004', 'Labor / Manpower',          40);

-- ---------------------------------------------------------------------------
-- Bill types
-- ---------------------------------------------------------------------------
insert into public.bill_types
  (id, category_id, name, requires_site, grow_smart_requirement, party_kind, default_settlement_mode, is_attendance)
values
  -- Office
  ('22222222-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000001', 'Water Bill',                false, 'optional',  'utility',    'office_cash_upi',        false),
  ('22222222-0000-4000-8000-000000000002', '11111111-0000-4000-8000-000000000001', 'Power/Electricity Bill',    false, 'optional',  'utility',    'office_cash_upi',        false),
  ('22222222-0000-4000-8000-000000000003', '11111111-0000-4000-8000-000000000001', 'Milk Bill',                 false, 'optional',  'utility',    'monthly_settlement',     false),
  ('22222222-0000-4000-8000-000000000004', '11111111-0000-4000-8000-000000000001', 'Stationery Bill',           false, 'optional',  'staff',      'office_cash_upi',        false),
  ('22222222-0000-4000-8000-000000000005', '11111111-0000-4000-8000-000000000001', 'Courier Bill',              false, 'optional',  'utility',    'office_cash_upi',        false),
  -- Site engineer
  ('22222222-0000-4000-8000-000000000006', '11111111-0000-4000-8000-000000000002', 'Petrol/Fuel Bill',          true,  'mandatory', 'staff',      'engineer_reimbursement', false),
  ('22222222-0000-4000-8000-000000000007', '11111111-0000-4000-8000-000000000002', 'Site Material Purchase',    true,  'mandatory', 'staff',      'engineer_reimbursement', false),
  ('22222222-0000-4000-8000-000000000008', '11111111-0000-4000-8000-000000000002', 'Site Misc. Expenses',       true,  'optional',  'staff',      'engineer_reimbursement', false),
  -- Vendor & logistics
  ('22222222-0000-4000-8000-000000000009', '11111111-0000-4000-8000-000000000003', 'Contractor Credit Bill',    true,  'optional',  'contractor', 'credit_pay_later',       false),
  ('22222222-0000-4000-8000-000000000010', '11111111-0000-4000-8000-000000000003', 'Driver Delivery Bill',      false, 'optional',  'driver',     'credit_pay_later',       false),
  -- Labor
  ('22222222-0000-4000-8000-000000000011', '11111111-0000-4000-8000-000000000004', 'Monthly Helper/Labor Attendance Sheet', true, 'optional', 'staff', 'monthly_settlement', true);

-- ---------------------------------------------------------------------------
-- Staff: 2 project engineers, 2 site engineers, 1 office staff
-- ---------------------------------------------------------------------------
insert into public.staff (id, employee_id, name, role, phone) values
  ('33333333-0000-4000-8000-000000000001', 'SC-EMP-101', 'Ravi Kumar Reddy',   'project_engineer', '9000000101'),
  ('33333333-0000-4000-8000-000000000002', 'SC-EMP-102', 'Srinivas Rao Goud',  'project_engineer', '9000000102'),
  ('33333333-0000-4000-8000-000000000003', 'SC-EMP-201', 'Mahesh Yadav',       'site_engineer',    '9000000201'),
  ('33333333-0000-4000-8000-000000000004', 'SC-EMP-202', 'Kiran Naik',         'site_engineer',    '9000000202'),
  ('33333333-0000-4000-8000-000000000005', 'SC-EMP-301', 'Lakshmi Prasanna',   'office_staff',     '9000000301');

-- ---------------------------------------------------------------------------
-- Sites
-- ---------------------------------------------------------------------------
insert into public.sites (id, name, client_name, location, project_engineer_id) values
  ('44444444-0000-4000-8000-000000000001', 'Gachibowli Tech Park HVAC',         'Skyline Tech Parks Pvt Ltd (demo)', 'Gachibowli, Hyderabad',   '33333333-0000-4000-8000-000000000001'),
  ('44444444-0000-4000-8000-000000000002', 'Jubilee Hills Commercial Tower',    'Jubilee Realty LLP (demo)',         'Jubilee Hills, Hyderabad', '33333333-0000-4000-8000-000000000002'),
  ('44444444-0000-4000-8000-000000000003', 'Secunderabad Hospital Chiller Site', 'CarePlus Hospitals (demo)',        'Secunderabad, Hyderabad',  '33333333-0000-4000-8000-000000000001');

-- ---------------------------------------------------------------------------
-- Contractors (copper pipes, ducting, refrigerant gas) and drivers
-- ---------------------------------------------------------------------------
insert into public.contractors (id, name, contact_person, phone, gstin, credit_terms_days) values
  ('55555555-0000-4000-8000-000000000001', 'Venkata Copper Pipes & Fittings', 'P. Venkatesh', '9000000401', '36AAAAA0000A1Z5', 30),
  ('55555555-0000-4000-8000-000000000002', 'Deccan Ducting Works',            'S. Anwar',     '9000000402', null,              45),
  ('55555555-0000-4000-8000-000000000003', 'Hyderabad Refrigerant Gases',     'M. Sharma',    '9000000403', '36BBBBB1111B1Z5', 15);

insert into public.drivers (id, name, phone, vehicle_number, settlement_type, rate_amount) values
  ('66666666-0000-4000-8000-000000000001', 'Ramesh Babu',  '9000000501', 'TS09UA1234', 'per_trip', 800),
  ('66666666-0000-4000-8000-000000000002', 'Saleem Khan',  '9000000502', 'TS10EB5678', 'per_day',  1200);

-- ---------------------------------------------------------------------------
-- One settlement covering two Venkata Copper bills (paid 15 days ago)
-- ---------------------------------------------------------------------------
insert into public.settlements (id, contractor_id, paid_on, payment_reference, notes) values
  ('77777777-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000001',
   ((now() - interval '15 days') at time zone 'Asia/Kolkata')::date, 'NEFT-UTR-000000000001', 'Demo settlement');

-- ---------------------------------------------------------------------------
-- 18 bills, inserted oldest first so inward numbers follow the dates.
-- days_ago → inward_at; bill_lag → bill_date is that many days before inward.
-- ---------------------------------------------------------------------------
insert into public.bills
  (id, inward_at, bill_date, bill_type_id, applicable_to, site_id, staff_id, contractor_id, driver_id,
   party_name, grow_smart_no, is_split, bill_no, amount, settlement_mode, status,
   settled_on, payment_reference, settlement_id, remarks)
select
  v.id::uuid,
  now() - make_interval(days => v.days_ago),
  ((now() - make_interval(days => v.days_ago)) at time zone 'Asia/Kolkata')::date - v.bill_lag,
  v.type_id::uuid,
  v.scope::public.applicable_to,
  v.site_id::uuid, v.staff_id::uuid, v.contractor_id::uuid, v.driver_id::uuid,
  v.party_name, v.gs, v.split, v.bill_no, v.amount,
  v.mode::public.settlement_mode, v.status::public.bill_status,
  case when v.status = 'settled'
       then coalesce(((now() - make_interval(days => v.settled_days_ago)) at time zone 'Asia/Kolkata')::date, null) end,
  v.pay_ref, v.settlement_id::uuid, v.remarks
from (values
  -- id,                                     days, lag, type,                                    scope,    site,                                    staff,                                   contractor,                              driver,                                  party,                  GS,             split, bill_no,          amount,    mode,                     status,                  settled_days, pay_ref,                  settlement,                             remarks
  ('88888888-0000-4000-8000-000000000001', 28, 2, '22222222-0000-4000-8000-000000000001', 'office', null,                                     null,                                     null,                                     null,                                     'Sai Aqua Water Supply', null,           false, 'SAW/2026/311',   1850.00,  'office_cash_upi',        'settled',               27,   'UPI-000000000001',       null,                                   null),
  ('88888888-0000-4000-8000-000000000002', 26, 3, '22222222-0000-4000-8000-000000000009', 'site',   '44444444-0000-4000-8000-000000000001', null,                                     '55555555-0000-4000-8000-000000000001', null,                                     null,                    null,           false, 'VCP-INV-0981',   125400.00,'credit_pay_later',       'settled',               15,   'NEFT-UTR-000000000001',  '77777777-0000-4000-8000-000000000001', null),
  ('88888888-0000-4000-8000-000000000003', 22, 5, '22222222-0000-4000-8000-000000000002', 'office', null,                                     null,                                     null,                                     null,                                     'TSSPDCL',               null,           false, 'TS-ELEC-55120',  14620.00, 'office_cash_upi',        'approved_for_payment',  null, null,                     null,                                   null),
  ('88888888-0000-4000-8000-000000000004', 20, 1, '22222222-0000-4000-8000-000000000009', 'site',   '44444444-0000-4000-8000-000000000003', null,                                     '55555555-0000-4000-8000-000000000001', null,                                     null,                    null,           false, 'VCP-INV-0994',   48600.00, 'credit_pay_later',       'settled',               15,   'NEFT-UTR-000000000001',  '77777777-0000-4000-8000-000000000001', null),
  ('88888888-0000-4000-8000-000000000005', 18, 1, '22222222-0000-4000-8000-000000000006', 'site',   '44444444-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000003', null,                                     null,                                     null,                    'GS-2026-8841', false, 'HP-PB-77812',    3500.00,  'engineer_reimbursement', 'matched_grow_smart',    null, null,                     null,                                   null),
  ('88888888-0000-4000-8000-000000000006', 16, 4, '22222222-0000-4000-8000-000000000009', 'site',   '44444444-0000-4000-8000-000000000002', null,                                     '55555555-0000-4000-8000-000000000002', null,                                     null,                    null,           false, 'DDW-2026-142',   86300.00, 'credit_pay_later',       'approved_for_payment',  null, null,                     null,                                   null),
  ('88888888-0000-4000-8000-000000000007', 14, 0, '22222222-0000-4000-8000-000000000006', 'site',   '44444444-0000-4000-8000-000000000003', '33333333-0000-4000-8000-000000000003', null,                                     null,                                     null,                    'GS-2026-8843', false, 'IOC-RS-20931',   4100.00,  'engineer_reimbursement', 'approved_for_payment',  null, null,                     null,                                   null),
  ('88888888-0000-4000-8000-000000000008', 12, 2, '22222222-0000-4000-8000-000000000007', 'site',   '44444444-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000003', null,                                     null,                                     null,                    'GS-2026-8850', false, 'HWS-5521',       18750.00, 'engineer_reimbursement', 'matched_grow_smart',    null, null,                     null,                                   null),
  ('88888888-0000-4000-8000-000000000009', 10, 0, '22222222-0000-4000-8000-000000000003', 'office', null,                                     null,                                     null,                                     null,                                     'Sai Milk Supply',       null,           false, null,             3200.00,  'monthly_settlement',     'inwarded',              null, null,                     null,                                   'Monthly milk card attached'),
  ('88888888-0000-4000-8000-000000000010',  9, 1, '22222222-0000-4000-8000-000000000010', 'site',   '44444444-0000-4000-8000-000000000001', null,                                     null,                                     '66666666-0000-4000-8000-000000000001', null,                    null,           false, 'TRIP-0412',      2400.00,  'credit_pay_later',       'inwarded',              null, null,                     null,                                   null),
  ('88888888-0000-4000-8000-000000000011',  8, 2, '22222222-0000-4000-8000-000000000009', 'site',   '44444444-0000-4000-8000-000000000003', null,                                     '55555555-0000-4000-8000-000000000003', null,                                     null,                    null,           false, 'HRG/26/0877',    32750.00, 'credit_pay_later',       'inwarded',              null, null,                     null,                                   'Missing GST number'),
  ('88888888-0000-4000-8000-000000000012',  7, 0, '22222222-0000-4000-8000-000000000004', 'office', null,                                     '33333333-0000-4000-8000-000000000005', null,                                     null,                                     null,                    null,           false, 'STN-1187',       2475.00,  'office_cash_upi',        'inwarded',              null, null,                     null,                                   null),
  ('88888888-0000-4000-8000-000000000013',  6, 1, '22222222-0000-4000-8000-000000000010', 'office', null,                                     null,                                     null,                                     '66666666-0000-4000-8000-000000000002', null,                    'GS-2026-8860', false, 'DAY-0601',       3600.00,  'credit_pay_later',       'matched_grow_smart',    null, null,                     null,                                   null),
  ('88888888-0000-4000-8000-000000000014',  5, 1, '22222222-0000-4000-8000-000000000007', 'site',   '44444444-0000-4000-8000-000000000002', '33333333-0000-4000-8000-000000000002', null,                                     null,                                     null,                    'GS-2026-8851', true,  'PEB-3301',       9200.00,  'engineer_reimbursement', 'inwarded',              null, null,                     null,                                   'Split 1 of 2'),
  ('88888888-0000-4000-8000-000000000015',  5, 1, '22222222-0000-4000-8000-000000000007', 'site',   '44444444-0000-4000-8000-000000000002', '33333333-0000-4000-8000-000000000002', null,                                     null,                                     null,                    'GS-2026-8851', true,  'PEB-3302',       6450.00,  'engineer_reimbursement', 'inwarded',              null, null,                     null,                                   'Split 2 of 2'),
  ('88888888-0000-4000-8000-000000000016',  4, 0, '22222222-0000-4000-8000-000000000006', 'site',   '44444444-0000-4000-8000-000000000002', '33333333-0000-4000-8000-000000000004', null,                                     null,                                     null,                    'GS-2026-8842', false, 'BP-PB-10293',    2800.00,  'engineer_reimbursement', 'inwarded',              null, null,                     null,                                   null),
  ('88888888-0000-4000-8000-000000000017',  3, 1, '22222222-0000-4000-8000-000000000008', 'site',   '44444444-0000-4000-8000-000000000003', '33333333-0000-4000-8000-000000000004', null,                                     null,                                     null,                    null,           false, null,             1150.00,  'engineer_reimbursement', 'inwarded',              null, null,                     null,                                   'Original receipt awaited'),
  ('88888888-0000-4000-8000-000000000018',  2, 0, '22222222-0000-4000-8000-000000000005', 'office', null,                                     null,                                     null,                                     null,                                     'Swift Courier Services', null,          false, 'SCS-88120',      640.00,   'office_cash_upi',        'inwarded',              null, null,                     null,                                   null)
) as v(id, days_ago, bill_lag, type_id, scope, site_id, staff_id, contractor_id, driver_id,
       party_name, gs, split, bill_no, amount, mode, status, settled_days_ago, pay_ref, settlement_id, remarks)
order by v.days_ago desc, v.id;

-- ---------------------------------------------------------------------------
-- Labor attendance for the current month:
--   Gachibowli → received (bill + sheet); Jubilee Hills & Secunderabad → pending.
-- ---------------------------------------------------------------------------
insert into public.bills
  (id, inward_at, bill_date, bill_type_id, applicable_to, site_id, staff_id, grow_smart_no,
   bill_no, amount, settlement_mode, status, remarks)
values
  ('88888888-0000-4000-8000-000000000019', now() - interval '1 hour', (now() at time zone 'Asia/Kolkata')::date,
   '22222222-0000-4000-8000-000000000011', 'site', '44444444-0000-4000-8000-000000000001',
   '33333333-0000-4000-8000-000000000001', 'GS-2026-8870',
   'ATT-GTP-' || to_char(now() at time zone 'Asia/Kolkata', 'MMYYYY'), 96000.00, 'monthly_settlement', 'inwarded',
   '8 helpers × 24 days');

insert into public.attendance_sheets (site_id, period_month, project_engineer_id, helpers_count, man_days, bill_id) values
  ('44444444-0000-4000-8000-000000000001',
   date_trunc('month', now() at time zone 'Asia/Kolkata')::date,
   '33333333-0000-4000-8000-000000000001', 8, 192, '88888888-0000-4000-8000-000000000019');
