-- ============================================================================
-- ZHEZGUYS Project Library: publish a project card, request access, discuss.
-- Run AFTER 0001_init.sql, in Supabase Dashboard → SQL Editor. Safe to re-run.
--
-- Who sees what (enforced by Row Level Security, not just hidden in the UI):
--   card (publications)      → every signed-in user, unless an admin hid it
--   full evaluation          → owner, admins, and users whose request was accepted
--   uploaded files           → same as above, and only if the owner ticked share_files
--   discussion (comments)    → owner, admins, and accepted users
-- ============================================================================

-- ---------- tables ------------------------------------------------------------
create table if not exists public.publications (
  id              uuid primary key default gen_random_uuid(),
  evaluation_id   uuid not null unique references public.evaluations (id) on delete cascade,
  owner_id        uuid not null references public.profiles (id) on delete cascade,
  -- copied from the evaluation/profile at publish time by a trigger
  team_name       text not null default '',
  team_number     text,
  city_region     text not null default '',
  project_title   text not null default '',
  project_stage   text not null default 'prototype',
  theme_match     text not null default 'partial',
  is_local_impact boolean not null default false,
  -- chosen by the team
  pitch           text not null check (char_length(pitch) between 10 and 300),
  show_score      boolean not null default false,
  total_score     int,               -- null unless show_score
  share_files     boolean not null default false,
  -- moderation
  is_hidden       boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists publications_created_idx on public.publications (created_at desc);

create table if not exists public.access_requests (
  id             uuid primary key default gen_random_uuid(),
  publication_id uuid not null references public.publications (id) on delete cascade,
  requester_id   uuid not null references public.profiles (id) on delete cascade,
  requester_name text not null default '',
  requester_team text not null default '',
  requester_city text not null default '',
  message        text not null default '' check (char_length(message) <= 500),
  status         text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  created_at     timestamptz not null default now(),
  decided_at     timestamptz,
  unique (publication_id, requester_id)
);
create index if not exists access_requests_requester_idx on public.access_requests (requester_id);

create table if not exists public.publication_comments (
  id             uuid primary key default gen_random_uuid(),
  publication_id uuid not null references public.publications (id) on delete cascade,
  author_id      uuid not null references public.profiles (id) on delete cascade,
  author_name    text not null default '',
  author_team    text not null default '',
  body           text not null check (char_length(body) between 1 and 2000),
  created_at     timestamptz not null default now()
);
create index if not exists publication_comments_pub_idx on public.publication_comments (publication_id, created_at);

-- ---------- access helpers (SECURITY DEFINER: avoid RLS recursion) -------------
create or replace function public.owns_publication(pub uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.publications where id = pub and owner_id = auth.uid());
$$;

create or replace function public.can_view_publication(pub uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (
    select 1 from public.publications p
    where p.id = pub
      and (p.owner_id = auth.uid()
           or (not p.is_hidden and exists (
                 select 1 from public.access_requests r
                 where r.publication_id = p.id and r.requester_id = auth.uid() and r.status = 'approved')))
  );
$$;

create or replace function public.can_view_shared_evaluation(ev uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.publications p
    join public.access_requests r on r.publication_id = p.id
    where p.evaluation_id = ev and not p.is_hidden
      and r.requester_id = auth.uid() and r.status = 'approved'
  );
$$;

create or replace function public.can_view_shared_file(object_path text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.publications p
    join public.evaluations e on e.id = p.evaluation_id
    join public.access_requests r on r.publication_id = p.id
    where p.share_files and not p.is_hidden
      and r.requester_id = auth.uid() and r.status = 'approved'
      and e.file_urls @> jsonb_build_array(jsonb_build_object('path', object_path))
  );
$$;

-- ---------- triggers: fill trusted fields server-side --------------------------
create or replace function public.publications_before_write()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  e public.evaluations;
  city text;
begin
  if tg_op = 'INSERT' then
    select * into e from public.evaluations where id = new.evaluation_id;
    if not found or e.user_id is distinct from auth.uid() then
      raise exception 'You can publish only your own evaluation';
    end if;
    select city_region into city from public.profiles where id = auth.uid();
    new.owner_id        := auth.uid();
    new.team_name       := e.team_name;
    new.team_number     := e.team_number;
    new.city_region     := coalesce(city, '');
    new.project_title   := e.project_title;
    new.project_stage   := e.project_stage;
    new.theme_match     := e.theme_match;
    new.is_local_impact := e.is_local_impact;
    new.is_hidden       := false;
    new.created_at      := now();
  else
    -- Only pitch / show_score / share_files are editable (column grants);
    -- only admins may change is_hidden.
    if not public.is_admin() then
      new.is_hidden := old.is_hidden;
    end if;
    select * into e from public.evaluations where id = old.evaluation_id;
  end if;
  new.total_score := case when new.show_score then e.total_score else null end;
  new.updated_at  := now();
  return new;
end;
$$;

drop trigger if exists publications_before_write on public.publications;
create trigger publications_before_write
  before insert or update on public.publications
  for each row execute function public.publications_before_write();

create or replace function public.access_requests_before_write()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  pub public.publications;
  me public.profiles;
begin
  if tg_op = 'INSERT' then
    select * into pub from public.publications where id = new.publication_id;
    if not found or pub.is_hidden then
      raise exception 'This project is not in the Library';
    end if;
    if pub.owner_id = auth.uid() then
      raise exception 'This is your own project';
    end if;
    select * into me from public.profiles where id = auth.uid();
    new.requester_id   := auth.uid();
    new.requester_name := coalesce(me.full_name, '');
    new.requester_team := coalesce(me.team_name, '');
    new.requester_city := coalesce(me.city_region, '');
    new.status         := 'pending';
    new.created_at     := now();
    new.decided_at     := null;
  elsif new.status is distinct from old.status then
    new.decided_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists access_requests_before_write on public.access_requests;
create trigger access_requests_before_write
  before insert or update on public.access_requests
  for each row execute function public.access_requests_before_write();

create or replace function public.comments_before_insert()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  me public.profiles;
begin
  select * into me from public.profiles where id = auth.uid();
  new.author_id   := auth.uid();
  new.author_name := coalesce(me.full_name, '');
  new.author_team := coalesce(me.team_name, '');
  new.created_at  := now();
  return new;
end;
$$;

drop trigger if exists comments_before_insert on public.publication_comments;
create trigger comments_before_insert
  before insert on public.publication_comments
  for each row execute function public.comments_before_insert();

-- ---------- privileges ----------------------------------------------------------
revoke all on public.publications, public.access_requests, public.publication_comments from anon;
revoke update on public.publications, public.access_requests, public.publication_comments from authenticated;

grant select, insert, delete on public.publications to authenticated;
grant update (pitch, show_score, share_files, is_hidden) on public.publications to authenticated;
grant select, insert, delete on public.access_requests to authenticated;
grant update (status) on public.access_requests to authenticated;
grant select, insert, delete on public.publication_comments to authenticated;
grant all on public.publications, public.access_requests, public.publication_comments to service_role;

grant execute on function public.owns_publication(uuid), public.can_view_publication(uuid),
  public.can_view_shared_evaluation(uuid), public.can_view_shared_file(text) to authenticated;

-- ---------- Row Level Security --------------------------------------------------
alter table public.publications          enable row level security;
alter table public.access_requests       enable row level security;
alter table public.publication_comments  enable row level security;

-- publications
drop policy if exists "publications: read cards" on public.publications;
create policy "publications: read cards" on public.publications
  for select to authenticated
  using (not is_hidden or owner_id = auth.uid() or public.is_admin());

drop policy if exists "publications: publish own" on public.publications;
create policy "publications: publish own" on public.publications
  for insert to authenticated
  with check (owner_id = auth.uid());

drop policy if exists "publications: edit own or admin" on public.publications;
create policy "publications: edit own or admin" on public.publications
  for update to authenticated
  using (owner_id = auth.uid() or public.is_admin())
  with check (owner_id = auth.uid() or public.is_admin());

drop policy if exists "publications: remove own or admin" on public.publications;
create policy "publications: remove own or admin" on public.publications
  for delete to authenticated
  using (owner_id = auth.uid() or public.is_admin());

-- access requests
drop policy if exists "requests: read mine or to my projects" on public.access_requests;
create policy "requests: read mine or to my projects" on public.access_requests
  for select to authenticated
  using (requester_id = auth.uid() or public.owns_publication(publication_id) or public.is_admin());

drop policy if exists "requests: send" on public.access_requests;
create policy "requests: send" on public.access_requests
  for insert to authenticated
  with check (requester_id = auth.uid());

drop policy if exists "requests: owner decides" on public.access_requests;
create policy "requests: owner decides" on public.access_requests
  for update to authenticated
  using (public.owns_publication(publication_id))
  with check (public.owns_publication(publication_id));

drop policy if exists "requests: cancel or remove" on public.access_requests;
create policy "requests: cancel or remove" on public.access_requests
  for delete to authenticated
  using (requester_id = auth.uid() or public.owns_publication(publication_id) or public.is_admin());

-- comments
drop policy if exists "comments: read with access" on public.publication_comments;
create policy "comments: read with access" on public.publication_comments
  for select to authenticated
  using (public.can_view_publication(publication_id));

drop policy if exists "comments: write with access" on public.publication_comments;
create policy "comments: write with access" on public.publication_comments
  for insert to authenticated
  with check (author_id = auth.uid() and public.can_view_publication(publication_id));

drop policy if exists "comments: delete own, owner or admin" on public.publication_comments;
create policy "comments: delete own, owner or admin" on public.publication_comments
  for delete to authenticated
  using (author_id = auth.uid() or public.owns_publication(publication_id) or public.is_admin());

-- accepted teams may read the shared evaluation (in addition to existing policies)
drop policy if exists "evaluations: read shared via library" on public.evaluations;
create policy "evaluations: read shared via library" on public.evaluations
  for select to authenticated
  using (public.can_view_shared_evaluation(id));

-- accepted teams may download files the owner chose to share
drop policy if exists "uploads: read shared via library" on storage.objects;
create policy "uploads: read shared via library" on storage.objects
  for select to authenticated
  using (bucket_id = 'project-uploads' and public.can_view_shared_file(name));
