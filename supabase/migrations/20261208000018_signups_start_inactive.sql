-- =============================================================================
-- 0018 · Self-sign-ups get no access
--
-- If "Allow new users to sign up" is left on in Supabase Auth, anyone could
-- register through the public API. Their profile used to start active (a
-- working clerk login). Now every profile starts INACTIVE; the two admin
-- paths switch it on explicitly:
--   * Master Data → Users  (admin_create_user, below)
--   * scripts/create-users.mjs (first admin, uses the secret key)
-- A stranger's account therefore sees nothing, and shows in Master Data →
-- Users as inactive, where an admin can delete-by-ignoring or activate it.
-- =============================================================================

alter table public.profiles alter column is_active set default false;

create or replace function public.admin_create_user(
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

  -- handle_new_user() created the (inactive) profile; set it up and switch it on.
  update public.profiles
     set role = p_role, full_name = v_name, must_change_password = true, is_active = true
   where id = v_id;
  return v_id;
end;
$$;

-- Trigger functions are not API calls (Supabase advisor
-- "security_definer_function_executable"). Triggers still fire without
-- EXECUTE; only direct /rpc calls are refused.
revoke execute on function public.assign_inward_no() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.log_bill_status() from public, anon, authenticated;
