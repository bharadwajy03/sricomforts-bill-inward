-- =============================================================================
-- 0014 · Dashboard (Phase 11, PRD §3.F): every dashboard figure in one call.
-- security invoker: built on search_bills / views, so the caller's RLS applies.
--   Period figures (inward date between p_from and p_to; null = open-ended):
--     bill_count, total_amount, by_type, by_site, by_status
--   Open items (any date): pending_gs, awaiting_approval, approved_unpaid, dues
--   Storage: from v_storage_stats
-- =============================================================================

create function public.dashboard_summary(p_from date default null, p_to date default null)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with r as (
    select * from public.search_bills(p_from => p_from, p_to => p_to)
  ),
  open_bills as (
    select status, count(*) as n, coalesce(sum(amount), 0) as amount
      from public.bills
     where status <> 'settled'
     group by status
  )
  select jsonb_build_object(
    'bill_count',   (select count(*) from r),
    'total_amount', (select coalesce(sum(amount), 0) from r),

    'by_type', coalesce((
      select jsonb_agg(t order by t.total_amount desc, t.bill_type_name)
        from (select bill_type_id, bill_type_name, category_name,
                     count(*) as bill_count, sum(amount) as total_amount
                from r
               group by bill_type_id, bill_type_name, category_name) t
    ), '[]'::jsonb),

    'by_site', coalesce((
      select jsonb_agg(s order by s.total_amount desc, s.site_name)
        from (select site_id,
                     case when applicable_to = 'office' then 'Main Office' else site_name end as site_name,
                     count(*) as bill_count,
                     sum(amount) as total_amount,
                     sum(amount) filter (where status <> 'settled') as unsettled_amount,
                     max(inward_at) as last_inward_at
                from r
               group by site_id, applicable_to, site_name) s
    ), '[]'::jsonb),

    'by_status', coalesce((
      select jsonb_object_agg(status, jsonb_build_object('bill_count', n, 'total_amount', amount))
        from (select status, count(*) as n, sum(amount) as amount from r group by status) st
    ), '{}'::jsonb),

    'pending_gs', (
      select jsonb_build_object('bill_count', coalesce(sum(n), 0), 'total_amount', coalesce(sum(amount), 0))
        from open_bills where status = 'inwarded'
    ),
    'awaiting_approval', (
      select jsonb_build_object('bill_count', coalesce(sum(n), 0), 'total_amount', coalesce(sum(amount), 0))
        from open_bills where status = 'matched_grow_smart'
    ),
    'approved_unpaid', (
      select jsonb_build_object('bill_count', coalesce(sum(n), 0), 'total_amount', coalesce(sum(amount), 0))
        from open_bills where status = 'approved_for_payment'
    ),

    'dues', (
      select jsonb_build_object(
               'contractors', coalesce(sum(outstanding) filter (where party_kind = 'contractor'), 0),
               'drivers',     coalesce(sum(outstanding) filter (where party_kind = 'driver'), 0),
               'parties',     count(*) filter (where outstanding > 0))
        from public.v_party_ledger
    ),

    'storage', (
      select jsonb_build_object('file_count', file_count, 'stored_kb', stored_kb,
                                'original_kb', original_kb, 'saved_kb', saved_kb, 'saved_pct', saved_pct)
        from public.v_storage_stats
    )
  );
$$;

revoke all on function public.dashboard_summary(date, date) from public, anon;
grant execute on function public.dashboard_summary(date, date) to authenticated;
