-- =============================================================================
-- 0011 · Inward Register search (Phase 7, PRD §3.F "Universal Filterable Register")
-- One filter definition shared by the register page, its totals and the
-- Excel/CSV export, so the export always matches what is on screen.
-- security invoker: the caller's RLS applies (v_bill_register is invoker too).
-- All filters are optional; null = no filter.
-- =============================================================================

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
