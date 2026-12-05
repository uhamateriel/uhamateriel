create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique,
  full_name text not null default 'Utilisateur UHA',
  role text not null default 'pending' check (role in ('invited', 'pending', 'student', 'professor', 'admin', 'blocked')),
  verified boolean not null default false,
  protected_admin boolean not null default false,
  last_sign_in_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.profiles add column if not exists protected_admin boolean not null default false;
alter table public.profiles add column if not exists last_sign_in_at timestamptz;

create table if not exists public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  name text not null default '?',
  room text not null default '?',
  photo_url text,
  status text not null default 'stored' check (status in ('stored', 'borrowed')),
  borrower text,
  borrower_id uuid references auth.users(id) on delete set null,
  borrowed_at timestamptz,
  returner text,
  returner_id uuid references auth.users(id) on delete set null,
  returned_at timestamptz,
  report_reason text,
  reported_by text,
  reported_at timestamptz,
  verified_by text,
  verified_at timestamptz,
  note text not null default '',
  added_by text not null default '',
  added_by_id uuid references auth.users(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.inventory_items add column if not exists note text not null default '';
alter table public.inventory_items add column if not exists added_by text not null default '';
alter table public.inventory_items add column if not exists added_by_id uuid references auth.users(id) on delete set null;

create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.bug_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_name text not null default 'Visiteur UHA',
  reporter_id uuid references auth.users(id) on delete set null,
  message text not null check (char_length(btrim(message)) between 8 and 3000),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.equipment_names (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.allowed_emails (
  email text primary key,
  added_at timestamptz not null default now()
);

create table if not exists public.blocked_emails (
  email text primary key,
  blocked_by uuid references auth.users(id) on delete set null,
  blocked_at timestamptz not null default now()
);

insert into public.app_settings (key, value) values
  ('level', '0'::jsonb),
  ('signupEnabled', 'true'::jsonb),
  ('allowlistEnabled', 'false'::jsonb),
  ('allowlist', '""'::jsonb)
on conflict (key) do nothing;

create or replace function public.current_role()
returns text language sql stable security definer set search_path = public, auth
as $$ select coalesce((select role from public.profiles where id = auth.uid()), 'invited') $$;

create or replace function public.current_level()
returns integer language sql stable security definer set search_path = public
as $$ select coalesce((select (value #>> '{}')::integer from public.app_settings where key = 'level'), 0) $$;

create or replace function public.current_profile_verified()
returns boolean language sql stable security definer set search_path = public, auth
as $$ select coalesce((select verified from public.profiles where id = auth.uid()), false) $$;

create or replace function public.can_access_app()
returns boolean language sql stable security definer set search_path = public, auth
as $$
  select public.current_role() = 'admin' or case public.current_level()
    when 0 then public.current_role() <> 'blocked'
    when 1 then auth.uid() is not null and public.current_role() not in ('invited', 'blocked')
    when 2 then auth.uid() is not null and public.current_profile_verified() and public.current_role() not in ('invited', 'pending', 'blocked')
    when 3 then auth.uid() is not null and public.current_role() = 'professor'
    else false
  end
$$;

create or replace function public.guard_signup()
returns trigger language plpgsql security definer set search_path = public, auth
as $$
declare
  enabled boolean;
  list_enabled boolean;
  allowed text;
begin
  if exists (
    select 1 from public.blocked_emails
    where lower(email) = lower(trim(coalesce(new.email, '')))
  ) then
    raise exception 'Cette adresse est bloquée et ne peut pas créer de compte.';
  end if;
  if not coalesce(new.is_anonymous, false) then
    select coalesce((value #>> '{}')::boolean, true) into enabled from public.app_settings where key = 'signupEnabled';
    if not coalesce(enabled, true) then
      raise exception 'Les inscriptions sont désactivées.';
    end if;
    select coalesce((value #>> '{}')::boolean, false) into list_enabled from public.app_settings where key = 'allowlistEnabled';
    if coalesce(list_enabled, false) then
      select coalesce(value #>> '{}', '') into allowed from public.app_settings where key = 'allowlist';
      if not exists (
        select 1 from regexp_split_to_table(coalesce(allowed, ''), E'[\\s,;]+') as entries(email)
        where lower(trim(entries.email)) = lower(new.email)
      ) then
        raise exception 'Cette adresse ne figure pas dans la liste autorisée.';
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists guard_signup_before_insert on auth.users;
create trigger guard_signup_before_insert before insert on auth.users
for each row execute function public.guard_signup();

create or replace function public.create_profile_for_new_user()
returns trigger language plpgsql security definer set search_path = public, auth
as $$
begin
  insert into public.profiles (id, email, full_name, role, verified)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', 'Utilisateur UHA'),
    case when new.is_anonymous then 'invited' else 'pending' end,
    false
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists create_profile_after_signup on auth.users;
create trigger create_profile_after_signup after insert on auth.users
for each row execute function public.create_profile_for_new_user();

create or replace function public.guard_profile_invited_role()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  user_is_anonymous boolean;
begin
  if new.role <> 'invited' then
    return new;
  end if;
  select users.is_anonymous into user_is_anonymous
  from auth.users as users
  where users.id = new.id;
  if not coalesce(user_is_anonymous, false) then
    raise exception 'Le rôle invité est réservé aux sessions anonymes.';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_profile_invited_role_before_insert on public.profiles;
create trigger guard_profile_invited_role_before_insert before insert on public.profiles
for each row execute function public.guard_profile_invited_role();
drop trigger if exists guard_profile_invited_role_before_update on public.profiles;
create trigger guard_profile_invited_role_before_update before update of role on public.profiles
for each row execute function public.guard_profile_invited_role();

create or replace function public.promote_upgraded_invited_profile()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if old.is_anonymous and not new.is_anonymous then
    update public.profiles
    set role = 'pending', verified = false
    where id = new.id and role = 'invited';
  end if;
  return new;
end;
$$;

drop trigger if exists promote_upgraded_invited_profile_after_auth_update on auth.users;
create trigger promote_upgraded_invited_profile_after_auth_update after update of is_anonymous on auth.users
for each row when (old.is_anonymous is distinct from new.is_anonymous)
execute function public.promote_upgraded_invited_profile();

create or replace function public.sync_profile_last_sign_in()
returns trigger language plpgsql security definer set search_path = public, auth
as $$
begin
  if new.last_sign_in_at is distinct from old.last_sign_in_at then
    update public.profiles set last_sign_in_at = new.last_sign_in_at where id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists sync_profile_last_sign_in_after_auth on auth.users;
create trigger sync_profile_last_sign_in_after_auth after update of last_sign_in_at on auth.users
for each row execute function public.sync_profile_last_sign_in();

create or replace function public.protect_primary_admin()
returns trigger language plpgsql security definer set search_path = public, auth
as $$
declare
  actor_id uuid := auth.uid();
  actor_is_primary_admin boolean := false;
begin
  if actor_id is null then
    return new;
  end if;

  if old.protected_admin and (
    new.role is distinct from old.role
    or new.protected_admin is distinct from true
  ) then
    if actor_id = old.id then
      raise exception 'Le premier administrateur ne peut pas modifier son propre rôle ni sa protection.';
    end if;
    raise exception 'Seul le premier administrateur peut gérer les rôles des autres administrateurs.';
  end if;

  if actor_id = old.id and new.role is distinct from old.role then
    raise exception 'Un compte ne peut pas modifier son propre rôle.';
  end if;

  select exists (
    select 1 from public.profiles
    where id = actor_id and role = 'admin' and protected_admin
  ) into actor_is_primary_admin;

  if new.role is distinct from old.role
    and (old.role = 'admin' or new.role = 'admin')
    and not actor_is_primary_admin then
    raise exception 'Seul le premier administrateur peut modifier le rôle d’un administrateur.';
  end if;
  return new;
end;
$$;

drop trigger if exists protect_primary_admin_before_update on public.profiles;
create trigger protect_primary_admin_before_update before update on public.profiles
for each row execute function public.protect_primary_admin();

create or replace function public.guard_inventory_update()
returns trigger language plpgsql security definer set search_path = public, auth
as $$
declare
  actor_role text := public.current_role();
begin
  if actor_role = 'admin' then
    new.updated_at := now();
    return new;
  end if;
  if actor_role not in ('professor', 'student', 'pending', 'invited') then
    raise exception 'Modification non autorisée.';
  end if;
  if old.status = 'borrowed' and new.status = 'borrowed' and old.borrower_id = auth.uid()
    and new.id is not distinct from old.id
    and new.photo_url is not distinct from old.photo_url
    and new.added_by is not distinct from old.added_by
    and new.added_by_id is not distinct from old.added_by_id
    and new.borrower is not distinct from old.borrower
    and new.borrower_id is not distinct from old.borrower_id
    and new.borrowed_at is not distinct from old.borrowed_at
    and new.returner is not distinct from old.returner
    and new.returner_id is not distinct from old.returner_id
    and new.returned_at is not distinct from old.returned_at
    and new.report_reason is not distinct from old.report_reason
    and new.reported_by is not distinct from old.reported_by
    and new.reported_at is not distinct from old.reported_at
    and new.verified_by is not distinct from old.verified_by
    and new.verified_at is not distinct from old.verified_at
    and new.created_by is not distinct from old.created_by
    and new.created_at is not distinct from old.created_at then
    new.updated_at := now();
    return new;
  end if;
  if new.name is distinct from old.name or new.room is distinct from old.room or new.photo_url is distinct from old.photo_url
    or new.note is distinct from old.note or new.added_by is distinct from old.added_by or new.added_by_id is distinct from old.added_by_id then
    raise exception 'Vous ne pouvez pas modifier les informations de référence du matériel.';
  end if;
  if actor_role <> 'professor' and (
    new.report_reason is distinct from old.report_reason or new.reported_by is distinct from old.reported_by
    or new.reported_at is distinct from old.reported_at or new.verified_by is distinct from old.verified_by
    or new.verified_at is distinct from old.verified_at
  ) then
    raise exception 'Seuls les professeurs peuvent signaler ou vérifier le matériel.';
  end if;
  if old.status = 'stored' and new.status = 'borrowed' and new.borrower_id = auth.uid() then
    if new.borrower is distinct from (select full_name from public.profiles where id = auth.uid()) or new.borrowed_at is null then
      raise exception 'Le nom et la date d’emprunt doivent correspondre à votre compte.';
    end if;
    new.updated_at := now();
    return new;
  end if;
  if old.status = 'borrowed' and new.status = 'stored' then
    if new.borrower is distinct from old.borrower or new.borrower_id is distinct from old.borrower_id
      or new.borrowed_at is distinct from old.borrowed_at
      or new.returner is distinct from (select full_name from public.profiles where id = auth.uid())
      or new.returner_id is distinct from auth.uid() or new.returned_at is null then
      raise exception 'Le retour doit être confirmé par le compte qui le range.';
    end if;
    new.updated_at := now();
    return new;
  end if;
  if actor_role = 'professor' and new.status = old.status then
    new.updated_at := now();
    return new;
  end if;
  raise exception 'Modification non autorisée.';
end;
$$;

create or replace function public.flag_overdue_inventory()
returns integer language plpgsql security definer set search_path = public
as $$
declare
  affected_rows integer;
begin
  update public.inventory_items
  set report_reason = 'Matériel non rangé depuis plus de 24 heures.',
      reported_by = 'Système automatique',
      reported_at = now(),
      updated_at = now()
  where status = 'borrowed'
    and borrowed_at <= now() - interval '24 hours'
    and coalesce(trim(report_reason), '') = '';
  get diagnostics affected_rows = row_count;
  return affected_rows;
end;
$$;

drop trigger if exists guard_inventory_update_before_update on public.inventory_items;
create trigger guard_inventory_update_before_update before update on public.inventory_items
for each row execute function public.guard_inventory_update();

alter table public.profiles enable row level security;
alter table public.inventory_items enable row level security;
alter table public.app_settings enable row level security;
alter table public.bug_reports enable row level security;
alter table public.rooms enable row level security;
alter table public.equipment_names enable row level security;
alter table public.allowed_emails enable row level security;
alter table public.blocked_emails enable row level security;

drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select using (
  id = auth.uid() or public.current_role() in ('professor', 'admin')
);
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update using (
  public.current_role() = 'admin' or (public.current_role() = 'professor' and role = 'pending')
) with check (
  public.current_role() = 'admin' or (public.current_role() = 'professor' and role = 'student')
);
drop policy if exists profiles_delete on public.profiles;
create policy profiles_delete on public.profiles for delete using (public.current_role() = 'admin' and not protected_admin);

drop policy if exists inventory_read on public.inventory_items;
create policy inventory_read on public.inventory_items for select using (public.can_access_app());
drop policy if exists inventory_add on public.inventory_items;
create policy inventory_add on public.inventory_items for insert with check (
  public.can_access_app() and public.current_role() in ('invited', 'pending', 'student', 'professor', 'admin')
  and status = 'borrowed' and borrower_id = auth.uid()
);
drop policy if exists inventory_update on public.inventory_items;
create policy inventory_update on public.inventory_items for update using (public.can_access_app())
with check (public.can_access_app());
drop policy if exists inventory_delete on public.inventory_items;
create policy inventory_delete on public.inventory_items for delete using (
  public.current_role() in ('admin', 'professor') or borrower_id = auth.uid() or returner_id = auth.uid()
);

drop policy if exists settings_read on public.app_settings;
create policy settings_read on public.app_settings for select using (
  key in ('level', 'signupEnabled', 'allowlistEnabled') or public.current_role() in ('professor', 'admin')
);
drop policy if exists settings_write on public.app_settings;
create policy settings_write on public.app_settings for all using (
  public.current_role() = 'admin' or (public.current_role() = 'professor' and key in ('level', 'signupEnabled', 'allowlistEnabled', 'allowlist'))
) with check (
  public.current_role() = 'admin' or (public.current_role() = 'professor' and key in ('level', 'signupEnabled', 'allowlistEnabled', 'allowlist'))
);

drop policy if exists bug_reports_submit on public.bug_reports;
create policy bug_reports_submit on public.bug_reports for insert to anon, authenticated
with check (
  public.can_access_app()
  and char_length(btrim(message)) between 8 and 3000
  and ((auth.uid() is null and reporter_id is null) or reporter_id = auth.uid())
);
drop policy if exists bug_reports_admin_read on public.bug_reports;
create policy bug_reports_admin_read on public.bug_reports for select to authenticated
using (public.current_role() = 'admin');
drop policy if exists bug_reports_admin_update on public.bug_reports;
create policy bug_reports_admin_update on public.bug_reports for update to authenticated
using (public.current_role() = 'admin')
with check (public.current_role() = 'admin');

drop policy if exists rooms_read on public.rooms;
create policy rooms_read on public.rooms for select using (public.can_access_app());
drop policy if exists rooms_manage on public.rooms;
create policy rooms_manage on public.rooms for all using (public.current_role() = 'admin') with check (public.current_role() = 'admin');
drop policy if exists names_read on public.equipment_names;
create policy names_read on public.equipment_names for select using (public.can_access_app());
drop policy if exists names_manage on public.equipment_names;
create policy names_manage on public.equipment_names for all using (public.current_role() = 'admin') with check (public.current_role() = 'admin');
drop policy if exists allowlist_admin on public.allowed_emails;
create policy allowlist_admin on public.allowed_emails for all using (public.current_role() = 'admin') with check (public.current_role() = 'admin');
drop policy if exists blocked_emails_admin on public.blocked_emails;
create policy blocked_emails_admin on public.blocked_emails for all using (public.current_role() = 'admin') with check (public.current_role() = 'admin');

grant usage on schema public to anon, authenticated;
grant select on public.inventory_items, public.rooms, public.equipment_names, public.app_settings to anon, authenticated;
grant insert, update, delete on public.inventory_items to authenticated;
grant select, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.app_settings, public.rooms, public.equipment_names, public.allowed_emails to authenticated;
grant select, insert, delete on public.blocked_emails to authenticated;
grant insert on public.bug_reports to anon, authenticated;
grant select, update on public.bug_reports to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('item-photos', 'item-photos', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

drop policy if exists item_photos_public_read on storage.objects;
create policy item_photos_public_read on storage.objects for select using (bucket_id = 'item-photos' and public.can_access_app());
drop policy if exists item_photos_admin_upload on storage.objects;
drop policy if exists item_photos_upload on storage.objects;
create policy item_photos_upload on storage.objects for insert to authenticated
with check (
  bucket_id = 'item-photos' and public.can_access_app()
  and (public.current_role() = 'admin' or (storage.foldername(name))[1] = auth.uid()::text)
);
drop policy if exists item_photos_admin_delete on storage.objects;
create policy item_photos_admin_delete on storage.objects for delete to authenticated
using (bucket_id = 'item-photos' and public.current_role() = 'admin');

create or replace function public.transfer_storage_ownership(p_source_user_id uuid, p_destination_user_id uuid)
returns integer language plpgsql security definer set search_path = ''
as $$
declare
  transferred_count integer;
begin
  update storage.objects
  set owner_id = p_destination_user_id::text
  where owner_id = p_source_user_id::text;
  get diagnostics transferred_count = row_count;
  return transferred_count;
end;
$$;
revoke all on function public.transfer_storage_ownership(uuid, uuid) from public, anon, authenticated;
grant execute on function public.transfer_storage_ownership(uuid, uuid) to service_role;

create extension if not exists pg_cron;
do $$
declare
  existing_job bigint;
begin
  select jobid into existing_job from cron.job where jobname = 'uha-flag-overdue-inventory';
  if existing_job is not null then
    perform cron.unschedule(existing_job);
  end if;
  perform cron.schedule(
    'uha-flag-overdue-inventory',
    '*/15 * * * *',
    'select public.flag_overdue_inventory();'
  );
end;
$$;
