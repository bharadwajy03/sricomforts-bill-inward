-- =============================================================================
-- 0013 · Credit Ledger (Phase 10): undo a settlement entered by mistake.
-- The settlement row is kept for the audit trail and marked reversed; its
-- bills go back to "Approved for Payment" (the workflow trigger clears the
-- settled date, reference and settlement link, and the status history logs it).
-- =============================================================================

alter table public.settlements
  add column reversed_at timestamptz,
  add column reversed_by uuid references auth.users (id) on delete set null;

comment on column public.settlements.reversed_at is
  'Set by undo_settlement(): the payment was entered by mistake and its bills were reopened.';

-- Same as 0004 plus the reversal columns (appended, so create or replace works).
create or replace view public.v_settlements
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
  st.created_by,
  st.reversed_at,
  st.reversed_by
from public.settlements st
left join public.contractors c on c.id = st.contractor_id
left join public.drivers d     on d.id = st.driver_id
left join public.bills b       on b.settlement_id = st.id
group by st.id, c.name, d.name;

create function public.undo_settlement(p_settlement_id uuid)
returns int
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_reversed timestamptz;
  v_count    int;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can undo a settlement.' using errcode = '42501';
  end if;

  select reversed_at into v_reversed
    from public.settlements
   where id = p_settlement_id
     for update;
  if not found then
    raise exception 'This settlement no longer exists.' using errcode = 'P0001';
  end if;
  if v_reversed is not null then
    raise exception 'This settlement has already been undone.' using errcode = 'P0001';
  end if;

  update public.bills
     set status = 'approved_for_payment'
   where settlement_id = p_settlement_id
     and status = 'settled';
  get diagnostics v_count = row_count;

  update public.settlements
     set reversed_at = now(),
         reversed_by = auth.uid()
   where id = p_settlement_id;

  return v_count;
end;
$$;

revoke all on function public.undo_settlement(uuid) from public, anon;
grant execute on function public.undo_settlement(uuid) to authenticated;
