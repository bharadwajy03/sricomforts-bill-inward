-- =============================================================================
-- 0017 · Simple passwords, no forced change (owner's decision 07/12/2026)
--
-- * Users may keep the default password 123456; changing it is optional
--   (Change password in the header). must_change_password is now only a
--   marker for the Users list ("Default password"), not a gate.
-- * Password rule: at least 6 characters, any characters. No letter/digit
--   requirement.
-- =============================================================================

create or replace function public.check_portal_password(p_password text)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_password is null or length(p_password) < 6 then
    raise exception 'Password must be at least 6 characters.' using errcode = 'P0001';
  end if;
  if octet_length(p_password) > 72 then
    raise exception 'Password must be at most 72 characters.' using errcode = 'P0001';
  end if;
end;
$$;

comment on column public.profiles.must_change_password is
  'True while the login still has the default password set by an admin (shown in the Users list; changing it is optional).';

create or replace function public.change_own_password(p_current text, p_new text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_session text := auth.jwt() ->> 'session_id';
begin
  if v_uid is null or not public.is_active_user() then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;

  if not exists (
    select 1 from auth.users
     where id = v_uid
       and encrypted_password = extensions.crypt(coalesce(p_current, ''), encrypted_password)
  ) then
    raise exception 'Your current password is not correct.' using errcode = 'P0001';
  end if;
  perform public.check_portal_password(p_new);

  update auth.users
     set encrypted_password = extensions.crypt(p_new, extensions.gen_salt('bf', 10)),
         updated_at = now()
   where id = v_uid;

  update public.profiles
     set must_change_password = (p_new = public.portal_default_password())
   where id = v_uid;

  -- Sign out every other PC; keep this browser signed in.
  delete from auth.sessions
   where user_id = v_uid
     and (v_session is null or id::text <> v_session);
end;
$$;
