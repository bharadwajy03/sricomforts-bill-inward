-- =============================================================================
-- 0009 · Admin user management from the portal (Master Data → Users)
--
-- Lets an admin create username logins and reset passwords from the app
-- WITHOUT giving the web server the Supabase secret key. The functions are
-- security definer (they write auth.users), and each one first checks
-- public.is_admin() for the calling session.
--
-- Role, full name and active/inactive are ordinary updates on
-- public.profiles (admin-only RLS + protect_profiles last-admin guard).
-- =============================================================================

-- Password policy (mirrors supabase/config.jsonc: ≥ 10 chars, letters + digits).
create function public.check_portal_password(p_password text)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_password is null or length(p_password) < 10 then
    raise exception 'Password must be at least 10 characters.' using errcode = 'P0001';
  end if;
  if octet_length(p_password) > 72 then
    raise exception 'Password must be at most 72 characters.' using errcode = 'P0001';
  end if;
  if p_password !~ '[A-Za-z]' or p_password !~ '[0-9]' then
    raise exception 'Password must contain both letters and digits.' using errcode = 'P0001';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- admin_create_user: returns the new user's id.
-- ---------------------------------------------------------------------------
create function public.admin_create_user(
  p_username  text,
  p_full_name text,
  p_role      public.app_role,
  p_password  text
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
  perform public.check_portal_password(p_password);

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
    extensions.crypt(p_password, extensions.gen_salt('bf', 10)), now(),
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
  update public.profiles set role = p_role, full_name = v_name where id = v_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- admin_set_password: sets a new password and signs the user out everywhere.
-- ---------------------------------------------------------------------------
create function public.admin_set_password(p_user_id uuid, p_password text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only an admin can reset passwords.' using errcode = '42501';
  end if;
  perform public.check_portal_password(p_password);

  update auth.users
     set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf', 10)),
         updated_at = now()
   where id = p_user_id;
  if not found then
    raise exception 'User not found.' using errcode = 'P0001';
  end if;

  delete from auth.sessions where user_id = p_user_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Deactivating a profile ends that user's sessions (refresh tokens cascade).
-- ---------------------------------------------------------------------------
create function public.end_sessions_on_deactivate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.is_active and not new.is_active then
    delete from auth.sessions where user_id = new.id;
  end if;
  return null;
end;
$$;

create trigger trg_profiles_end_sessions
  after update of is_active on public.profiles
  for each row execute function public.end_sessions_on_deactivate();

revoke all on function public.check_portal_password(text) from public, anon;
revoke all on function public.admin_create_user(text, text, public.app_role, text) from public, anon;
revoke all on function public.admin_set_password(uuid, text) from public, anon;
revoke all on function public.end_sessions_on_deactivate() from public, anon, authenticated;
grant execute on function public.admin_create_user(text, text, public.app_role, text) to authenticated;
grant execute on function public.admin_set_password(uuid, text) to authenticated;
