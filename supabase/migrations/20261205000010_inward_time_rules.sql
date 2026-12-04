-- =============================================================================
-- 0010 · Inward date & time rules (Phase 6)
-- PRD §3.B: "Inward Date & Time — defaults to today/now". The clerk may record
-- a bill that physically arrived earlier, but:
--   * never in the future (5-minute tolerance for clock drift),
--   * clerks at most 31 days back (admins: any past date, e.g. backlog entry),
--   * fixed after saving — the inward number's year comes from it.
-- System statements (seed, auth.uid() is null) are not restricted.
-- Runs before trg_bills_a_assign_inward_no ("a0" sorts before "a_").
-- =============================================================================

create function public.check_inward_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.uid() is null then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    new.inward_at := old.inward_at;
    return new;
  end if;

  new.inward_at := coalesce(new.inward_at, now());
  if new.inward_at > now() + interval '5 minutes' then
    raise exception 'Inward date and time cannot be in the future.' using errcode = 'P0001';
  end if;
  if not public.is_admin() and new.inward_at < now() - interval '31 days' then
    raise exception 'Inward date can be at most 31 days back. Ask an admin to enter older bills.'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger trg_bills_a0_check_inward_at
  before insert or update of inward_at on public.bills
  for each row execute function public.check_inward_at();

-- ---------------------------------------------------------------------------
-- Display names for "entered by / changed by" columns. Clerks cannot read
-- other profiles (RLS), so this returns only id + full name, to active users.
-- ---------------------------------------------------------------------------
create function public.user_display_names(p_ids uuid[])
returns table (id uuid, full_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, coalesce(nullif(p.full_name, ''), p.username)
    from public.profiles p
   where public.is_active_user()
     and p.id = any (p_ids);
$$;

revoke all on function public.check_inward_at() from public, anon, authenticated;
revoke all on function public.user_display_names(uuid[]) from public, anon;
grant execute on function public.user_display_names(uuid[]) to authenticated;
