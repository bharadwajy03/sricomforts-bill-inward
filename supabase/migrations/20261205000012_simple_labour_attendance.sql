-- =============================================================================
-- 0012 · Labour attendance becomes an ordinary bill type (owner decision 05/12/2026)
-- No Labor Attendance page or month tracker: the monthly sheet is inwarded like
-- any other bill under the "Labour Attendance" bill type. Removes the
-- attendance_sheets table, its RPCs and the bill_types.is_attendance flag.
-- =============================================================================

-- The special type keeps its id (existing bills stay linked) and gets the plain name.
update public.bill_types set name = 'Labour Attendance' where is_attendance;

drop function public.attendance_tracker(date);
drop function public.record_attendance_sheet(uuid, date, integer, numeric, numeric, date,
  public.settlement_mode, uuid, text, uuid, text);
drop table public.attendance_sheets;

-- v_bill_register exposes is_attendance: rebuild it (and the search functions
-- whose row type is the view) without the column.
drop function public.search_bills_totals(date, date, text, uuid, uuid, public.party_kind, uuid, text,
  public.bill_status, public.settlement_mode, text, text);
drop function public.search_bills(date, date, text, uuid, uuid, public.party_kind, uuid, text,
  public.bill_status, public.settlement_mode, text, text);
drop view public.v_bill_register;

drop index public.bill_types_one_attendance_type;
alter table public.bill_types drop column is_attendance;

-- Same definition as 0004, minus is_attendance.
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

-- Same definitions as 0011.
create function public.search_bills(
  p_from        date                   default null,  -- inward date (India time), inclusive
  p_to          date                   default null,
  p_site        text                   default null,  -- a site uuid, or 'office' for Main Office bills
  p_category    uuid                   default null,
  p_bill_type   uuid                   default null,
  p_party_kind  public.party_kind      default null,
  p_party_id    uuid                   default null,  -- staff / contractor / driver id
  p_party_name  text                   default null,  -- utility provider name (exact, case-insensitive)
  p_status      public.bill_status     default null,
  p_settlement  public.settlement_mode default null,
  p_gs          text                   default null,  -- Grow Smart number, partial match
  p_q           text                   default null   -- inward no., bill no., party, GS no. or remarks
)
returns setof public.v_bill_register
language sql
stable
security invoker
set search_path = ''
as $$
  select r.*
    from public.v_bill_register r
   where (p_from is null or r.inward_date >= p_from)
     and (p_to   is null or r.inward_date <= p_to)
     and (p_site is null
          or (p_site = 'office' and r.applicable_to = 'office')
          or (p_site <> 'office' and r.site_id::text = p_site))
     and (p_category  is null or r.category_id = p_category)
     and (p_bill_type is null or r.bill_type_id = p_bill_type)
     and (p_party_kind is null or r.party_kind = p_party_kind)
     and (p_party_id  is null or r.party_id = p_party_id)
     and (p_party_name is null or (r.party_kind = 'utility' and lower(r.party_name) = lower(btrim(p_party_name))))
     and (p_status     is null or r.status = p_status)
     and (p_settlement is null or r.settlement_mode = p_settlement)
     and (nullif(btrim(p_gs), '') is null
          or r.grow_smart_no like '%' || upper(regexp_replace(btrim(p_gs), '[%_\\]', '', 'g')) || '%')
     and (nullif(btrim(p_q), '') is null
          or concat_ws(' ', r.inward_no, r.bill_no, r.party_name, r.grow_smart_no, r.remarks, r.site_name, r.bill_type_name)
             ilike '%' || regexp_replace(btrim(p_q), '[%_\\]', '', 'g') || '%')
   order by r.inward_at desc, r.inward_no desc;
$$;

create function public.search_bills_totals(
  p_from        date                   default null,
  p_to          date                   default null,
  p_site        text                   default null,
  p_category    uuid                   default null,
  p_bill_type   uuid                   default null,
  p_party_kind  public.party_kind      default null,
  p_party_id    uuid                   default null,
  p_party_name  text                   default null,
  p_status      public.bill_status     default null,
  p_settlement  public.settlement_mode default null,
  p_gs          text                   default null,
  p_q           text                   default null
)
returns table (bill_count bigint, total_amount numeric, unsettled_amount numeric)
language sql
stable
security invoker
set search_path = ''
as $$
  select count(*),
         coalesce(sum(amount), 0),
         coalesce(sum(amount) filter (where status <> 'settled'), 0)
    from public.search_bills(p_from, p_to, p_site, p_category, p_bill_type, p_party_kind,
                             p_party_id, p_party_name, p_status, p_settlement, p_gs, p_q);
$$;

revoke all on function public.search_bills(date, date, text, uuid, uuid, public.party_kind, uuid, text,
  public.bill_status, public.settlement_mode, text, text) from public, anon;
revoke all on function public.search_bills_totals(date, date, text, uuid, uuid, public.party_kind, uuid, text,
  public.bill_status, public.settlement_mode, text, text) from public, anon;
grant execute on function public.search_bills(date, date, text, uuid, uuid, public.party_kind, uuid, text,
  public.bill_status, public.settlement_mode, text, text) to authenticated;
grant execute on function public.search_bills_totals(date, date, text, uuid, uuid, public.party_kind, uuid, text,
  public.bill_status, public.settlement_mode, text, text) to authenticated;
