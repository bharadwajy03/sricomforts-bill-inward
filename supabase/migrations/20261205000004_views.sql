-- =============================================================================
-- 0004 · Reporting views (security_invoker = true → RLS of the caller applies)
-- See PLAN.md §1.6
-- =============================================================================

-- ---------------------------------------------------------------------------
-- v_bill_register — one row per bill with display names (register, exports,
-- Grow Smart lookup, dashboard aggregates)
-- ---------------------------------------------------------------------------
create view public.v_bill_register
with (security_invoker = true)
as
select
  b.id,
  b.inward_no,
  b.inward_at,
  (b.inward_at at time zone 'Asia/Kolkata')::date as inward_date,
  b.bill_type_id,
  bt.name                         as bill_type_name,
  bt.category_id,
  bc.name                         as category_name,
  bt.is_attendance,
  b.applicable_to,
  b.site_id,
  s.name                          as site_name,
  case
    when b.staff_id is not null then 'staff'
    when b.contractor_id is not null then 'contractor'
    when b.driver_id is not null then 'driver'
    when b.party_name is not null then 'utility'
    else 'none'
  end::public.party_kind          as party_kind,
  coalesce(b.staff_id, b.contractor_id, b.driver_id) as party_id,
  coalesce(st.name, c.name, d.name, b.party_name)    as party_name,
  b.staff_id,
  b.contractor_id,
  b.driver_id,
  b.grow_smart_no,
  b.is_split,
  b.bill_no,
  b.bill_date,
  b.amount,
  b.settlement_mode,
  b.status,
  b.matched_at,
  b.approved_at,
  b.settled_on,
  b.payment_reference,
  b.settlement_id,
  b.attachment_id,
  a.storage_path                  as attachment_path,
  a.mime_type                     as attachment_mime_type,
  a.compressed_size_kb            as attachment_size_kb,
  b.remarks,
  b.created_at,
  b.created_by,
  b.updated_at
from public.bills b
join public.bill_types bt       on bt.id = b.bill_type_id
join public.bill_categories bc  on bc.id = bt.category_id
left join public.sites s        on s.id = b.site_id
left join public.staff st       on st.id = b.staff_id
left join public.contractors c  on c.id = b.contractor_id
left join public.drivers d      on d.id = b.driver_id
left join public.attachments a  on a.id = b.attachment_id;

-- ---------------------------------------------------------------------------
-- v_site_summary — bill count and ₹ total per site and bill type
-- ---------------------------------------------------------------------------
create view public.v_site_summary
with (security_invoker = true)
as
select
  s.id                          as site_id,
  s.name                        as site_name,
  s.client_name,
  s.status                      as site_status,
  bt.id                         as bill_type_id,
  bt.name                       as bill_type_name,
  count(b.id)::int              as bill_count,
  coalesce(sum(b.amount), 0)    as total_amount,
  max(b.inward_at)              as last_inward_at
from public.sites s
join public.bills b       on b.site_id = s.id
join public.bill_types bt on bt.id = b.bill_type_id
group by s.id, s.name, s.client_name, s.status, bt.id, bt.name;

-- ---------------------------------------------------------------------------
-- v_party_ledger — Credit Ledger: billed / paid / outstanding per party
-- ---------------------------------------------------------------------------
create view public.v_party_ledger
with (security_invoker = true)
as
select
  'contractor'::public.party_kind                                   as party_kind,
  c.id                                                              as party_id,
  c.name                                                            as party_name,
  c.phone,
  c.credit_terms_days,
  c.is_active,
  count(b.id)::int                                                  as bill_count,
  coalesce(sum(b.amount), 0)                                        as total_billed,
  coalesce(sum(b.amount) filter (where b.status = 'settled'), 0)    as total_paid,
  coalesce(sum(b.amount) filter (where b.status <> 'settled'), 0)   as outstanding,
  count(b.id) filter (where b.status <> 'settled')::int             as unpaid_count,
  min(b.bill_date) filter (where b.status <> 'settled')             as oldest_unpaid_bill_date
from public.contractors c
left join public.bills b on b.contractor_id = c.id
group by c.id
union all
select
  'driver'::public.party_kind,
  d.id,
  d.name,
  d.phone,
  null::int,
  d.is_active,
  count(b.id)::int,
  coalesce(sum(b.amount), 0),
  coalesce(sum(b.amount) filter (where b.status = 'settled'), 0),
  coalesce(sum(b.amount) filter (where b.status <> 'settled'), 0),
  count(b.id) filter (where b.status <> 'settled')::int,
  min(b.bill_date) filter (where b.status <> 'settled')
from public.drivers d
left join public.bills b on b.driver_id = d.id
group by d.id;

-- ---------------------------------------------------------------------------
-- v_settlements — payment history with derived totals
-- ---------------------------------------------------------------------------
create view public.v_settlements
with (security_invoker = true)
as
select
  st.id,
  case when st.contractor_id is not null then 'contractor' else 'driver' end::public.party_kind as party_kind,
  coalesce(st.contractor_id, st.driver_id)  as party_id,
  coalesce(c.name, d.name)                  as party_name,
  st.paid_on,
  st.payment_reference,
  st.notes,
  count(b.id)::int                          as bill_count,
  coalesce(sum(b.amount), 0)                as total_amount,
  st.created_at,
  st.created_by
from public.settlements st
left join public.contractors c on c.id = st.contractor_id
left join public.drivers d     on d.id = st.driver_id
left join public.bills b       on b.settlement_id = st.id
group by st.id, c.name, d.name;

-- ---------------------------------------------------------------------------
-- v_storage_stats — dashboard storage card (attachments in use by bills)
-- ---------------------------------------------------------------------------
create view public.v_storage_stats
with (security_invoker = true)
as
select
  count(*)::int                                                 as file_count,
  count(*) filter (where a.was_compressed)::int                 as compressed_count,
  coalesce(sum(a.original_size_kb), 0)                          as original_kb,
  coalesce(sum(a.compressed_size_kb), 0)                        as stored_kb,
  coalesce(sum(a.original_size_kb - a.compressed_size_kb), 0)   as saved_kb,
  case when coalesce(sum(a.original_size_kb), 0) = 0 then 0
       else round(100 * sum(a.original_size_kb - a.compressed_size_kb) / sum(a.original_size_kb), 1)
  end                                                           as saved_pct
from public.attachments a;
