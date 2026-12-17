-- ============================================================================
-- ZHEZGUYS AI Innovation Project Evaluator — Supabase schema
-- Run once in Supabase Dashboard → SQL Editor (or `supabase db push`).
-- Safe to re-run: every object is created with IF NOT EXISTS / OR REPLACE.
-- ============================================================================

-- ---------- profiles --------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text not null default '',
  full_name   text not null default '',
  team_name   text not null default '',
  team_number text,
  city_region text not null default '',
  role        text not null default 'participant'
              check (role in ('participant', 'coach', 'judge')),
  is_admin    boolean not null default false,
  created_at  timestamptz not null default now()
);

-- ---------- evaluations -----------------------------------------------------
create table if not exists public.evaluations (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references public.profiles (id) on delete cascade,
  team_name           text not null,
  team_number         text,
  project_title       text not null,
  project_stage       text not null check (project_stage in ('concept', 'prototype', 'mvp')),
  theme_match         text not null check (theme_match in ('aligned', 'partial', 'off_topic')),
  is_local_impact     boolean not null default false,
  input_text          text not null default '',
  file_urls           jsonb not null default '[]'::jsonb,
  rubric_scores       jsonb not null,          -- 10 criteria: {score, justification, exceeds_comment}
  total_score         int not null check (total_score between 10 and 40),
  core_values_score   int not null check (core_values_score between 5 and 20),
  effectiveness_score int not null check (effectiveness_score between 1 and 10),
  scalability_score   int not null check (scalability_score between 1 and 10),
  ai_feedback         jsonb not null default '{}'::jsonb,
  created_at          timestamptz not null default now()
);

create index if not exists evaluations_user_created_idx on public.evaluations (user_id, created_at desc);
create index if not exists evaluations_created_idx on public.evaluations (created_at desc);

-- ---------- helper: is the current user an admin? --------------------------
-- SECURITY DEFINER so it can read profiles without tripping over RLS recursion.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false);
$$;

-- ---------- create a profile row for every new auth user -------------------
-- Sign-up form passes full_name, team_name, team_number, city_region, role
-- as user metadata; Google OAuth passes full_name/name only.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  r text := coalesce(meta ->> 'role', 'participant');
begin
  if r not in ('participant', 'coach', 'judge') then
    r := 'participant';
  end if;
  insert into public.profiles (id, email, full_name, team_name, team_number, city_region, role)
  values (
    new.id,
    coalesce(new.email, ''),
    left(coalesce(meta ->> 'full_name', meta ->> 'name', ''), 120),
    left(coalesce(meta ->> 'team_name', ''), 80),
    nullif(left(coalesce(meta ->> 'team_number', ''), 20), ''),
    left(coalesce(meta ->> 'city_region', ''), 120),
    r
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Table privileges ----------------------------------------------
-- Newer Supabase projects do not grant table access to API roles automatically.
-- RLS policies below still decide which rows each user can see.
grant usage on schema public to anon, authenticated, service_role;
grant select on public.profiles to authenticated;
grant select, delete on public.evaluations to authenticated;
grant all on public.profiles, public.evaluations to service_role;
grant execute on function public.is_admin() to authenticated, service_role;

-- ---------- Row Level Security ---------------------------------------------
alter table public.profiles    enable row level security;
alter table public.evaluations enable row level security;

drop policy if exists "profiles: read own or admin" on public.profiles;
create policy "profiles: read own or admin" on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_admin());

drop policy if exists "profiles: update own" on public.profiles;
create policy "profiles: update own" on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- Users may change only these columns. is_admin, email, id, created_at stay locked.
revoke update on public.profiles from authenticated, anon;
grant update (full_name, team_name, team_number, city_region, role) on public.profiles to authenticated;

drop policy if exists "evaluations: read own or admin" on public.evaluations;
create policy "evaluations: read own or admin" on public.evaluations
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- No INSERT/UPDATE/DELETE policies for users on purpose: evaluations are written
-- only by the `evaluate-project` Edge Function with the service role key,
-- so nobody can forge their own scores from the browser.
drop policy if exists "evaluations: admin delete" on public.evaluations;
create policy "evaluations: admin delete" on public.evaluations
  for delete to authenticated
  using (public.is_admin());

-- ---------- Storage: project-uploads bucket --------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'project-uploads', 'project-uploads', false, 10485760,
  array['application/pdf', 'image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Files live under <user_id>/<uuid>-<name>. Users touch only their own folder.
drop policy if exists "uploads: insert own folder" on storage.objects;
create policy "uploads: insert own folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'project-uploads' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "uploads: read own or admin" on storage.objects;
create policy "uploads: read own or admin" on storage.objects
  for select to authenticated
  using (bucket_id = 'project-uploads' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

drop policy if exists "uploads: delete own" on storage.objects;
create policy "uploads: delete own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'project-uploads' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- Make yourself an admin (run separately, with your email) --------
-- update public.profiles set is_admin = true where email = 'you@example.com';
