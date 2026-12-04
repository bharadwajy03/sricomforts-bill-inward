-- =============================================================================
-- 0007 · Username login (owner decision 05/12/2026: no email for staff)
--
-- Staff sign in with a username + password. Supabase Auth still needs an
-- email-shaped identifier, so each user is created as
--   <username>@users.sricomforts.internal
-- That address is internal only: no mail is ever sent, sign-up is disabled
-- and password resets are done by an admin. See lib/auth/username.ts.
-- =============================================================================

alter table public.profiles add column username text;

update public.profiles
   set username = lower(split_part(email, '@', 1))
 where username is null;

alter table public.profiles
  alter column username set not null,
  add constraint profiles_username_format
    check (username ~ '^[a-z][a-z0-9._-]{2,29}$');

create unique index profiles_username_key on public.profiles (username);

comment on column public.profiles.username is
  'Login name (lower-case). The auth email is <username>@users.sricomforts.internal.';

-- Re-create the sign-up trigger function to fill username.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_username text := lower(coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'username'), ''),
    split_part(new.email, '@', 1)
  ));
begin
  insert into public.profiles (id, email, username, full_name, role)
  values (
    new.id,
    new.email,
    v_username,
    coalesce(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), v_username),
    -- app_metadata can only be set with the secret key, so this is safe.
    case when new.raw_app_meta_data ->> 'role' = 'admin' then 'admin'::public.app_role
         else 'clerk'::public.app_role end
  );
  return new;
end;
$$;

-- Usernames never change after creation (the login email is derived from it).
create or replace function public.protect_profiles()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.id := old.id;
  new.username := old.username;
  new.email := old.email;
  new.created_at := old.created_at;
  new.updated_at := now();

  if old.role = 'admin' and old.is_active
     and (new.role <> 'admin' or not new.is_active)
     and not exists (
       select 1 from public.profiles p
       where p.id <> old.id and p.role = 'admin' and p.is_active
     ) then
    raise exception 'At least one active admin is required.'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;
