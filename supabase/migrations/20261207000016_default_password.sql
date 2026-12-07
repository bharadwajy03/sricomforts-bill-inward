-- =============================================================================
-- 0016 · Default password for new logins + "change it at first sign-in"
--
-- An admin adds a login (or resets one) without typing a password: the
-- account gets the default password 123456 and must_change_password = true.
-- The portal then sends that user to "Change your password" and lets them do
-- nothing else until they choose their own (change_own_password below).
-- The default is defined in portal_default_password() below and shown to
-- the admin by the portal (lib/masters/schemas.ts DEFAULT_PASSWORD).
-- =============================================================================

alter table public.profiles
  add column must_change_password boolean not null default false;

comment on column public.profiles.must_change_password is
  'True while the login still has the default password set by an admin.';

-- The single place the default password is defined.
create function public.portal_default_password()
returns text
language sql
immutable
set search_path = ''
as $$ select '123456'::text $$;

-- ---------------------------------------------------------------------------
-- admin_create_user: no password argument any more.
-- ---------------------------------------------------------------------------
drop function public.admin_create_user(text, text, public.app_role, text);

create function public.admin_create_user(
  p_username  text,
  p_full_name text,
  p_role      public.app_role
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_username text := lower(btrim(coalesce(p_username, '')));
  v_name     text := btrim(coalesce(p_full_name, ''));
  v_email    text;
  v_id       uuid := gen_random_uuid();
begin
  if not public.is_admin() then
    raise exception 'Only an admin can add users.' using errcode = '42501';
  end if;
  if v_username !~ '^[a-z][a-z0-9._-]{2,29}$' then
    raise exception 'Username must be 3–30 characters, start with a letter and use only letters, digits, . _ -'
      using errcode = 'P0001';
  end if;
  if length(v_name) < 2 then
    raise exception 'Enter the person''s full name.' using errcode = 'P0001';
  end if;

  v_email := v_username || '@users.sricomforts.internal';   -- keep in sync with lib/auth/username.ts
  if exists (select 1 from public.profiles where username = v_username)
     or exists (select 1 from auth.users where email = v_email) then
    raise exception 'The username "%" is already taken.', v_username using errcode = '23505';
  end if;

  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  ) values (
    '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
    extensions.crypt(public.portal_default_password(), extensions.gen_salt('bf', 10)), now(),
    '', '', '', '',
    jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email'), 'role', p_role::text),
    jsonb_build_object('username', v_username, 'full_name', v_name),
    now(), now()
  );

  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (
    v_id::text, v_id,
    jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', false, 'phone_verified', false),
    'email', null, now(), now()
  );

  -- handle_new_user() created the profile; make sure role/name are exact.
  update public.profiles
     set role = p_role, full_name = v_name, must_change_password = true
   where id = v_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- admin_set_password → admin_reset_password: back to the default, signed out
-- everywhere, must choose a new one at the next sign-in.
-- ---------------------------------------------------------------------------
drop function public.admin_set_password(uuid, text);

create function public.admin_reset_password(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only an admin can reset passwords.' using errcode = '42501';
  end if;

  update auth.users
     set encrypted_password = extensions.crypt(public.portal_default_password(), extensions.gen_salt('bf', 10)),
         updated_at = now()
   where id = p_user_id;
  if not found then
    raise exception 'User not found.' using errcode = 'P0001';
  end if;

  update public.profiles set must_change_password = true where id = p_user_id;
  delete from auth.sessions where user_id = p_user_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- change_own_password: the signed-in user replaces their password.
-- Checks the current one, applies the policy, refuses the default, ends the
-- user's other sessions and clears must_change_password.
-- ---------------------------------------------------------------------------
create function public.change_own_password(p_current text, p_new text)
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

  if p_new = public.portal_default_password() then
    raise exception 'Choose a password other than the default one.' using errcode = 'P0001';
  end if;
  if p_new = p_current then
    raise exception 'The new password must be different from the current one.' using errcode = 'P0001';
  end if;
  perform public.check_portal_password(p_new);

  update auth.users
     set encrypted_password = extensions.crypt(p_new, extensions.gen_salt('bf', 10)),
         updated_at = now()
   where id = v_uid;

  update public.profiles set must_change_password = false where id = v_uid;

  -- Sign out every other PC; keep this browser signed in.
  delete from auth.sessions
   where user_id = v_uid
     and (v_session is null or id::text <> v_session);
end;
$$;

revoke all on function public.portal_default_password() from public, anon, authenticated;
revoke all on function public.admin_create_user(text, text, public.app_role) from public, anon;
revoke all on function public.admin_reset_password(uuid) from public, anon;
revoke all on function public.change_own_password(text, text) from public, anon;
grant execute on function public.admin_create_user(text, text, public.app_role) to authenticated;
grant execute on function public.admin_reset_password(uuid) to authenticated;
grant execute on function public.change_own_password(text, text) to authenticated;
