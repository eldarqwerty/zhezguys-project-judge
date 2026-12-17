-- ============================================================================
-- Forum: open Q&A board between FLL teams (topics, replies, best answer).
-- Run AFTER 0003_discussion_media.sql, in Supabase Dashboard → SQL Editor. Safe to re-run.
--
-- Every signed-in user reads and posts. Admins pin, lock, hide and delete.
-- Anti-spam: 5 new topics per day and 30 replies per hour per user (admins exempt).
-- ============================================================================

create table if not exists public.forum_topics (
  id               uuid primary key default gen_random_uuid(),
  author_id        uuid not null references public.profiles (id) on delete cascade,
  author_name      text not null default '',
  author_team      text not null default '',
  author_city      text not null default '',
  category         text not null default 'other'
                   check (category in ('innovation', 'robot', 'core_values', 'other')),
  title            text not null check (char_length(btrim(title)) between 5 and 140),
  body             text not null default '' check (char_length(body) <= 4000),
  attachments      jsonb not null default '[]'::jsonb
                   check (jsonb_typeof(attachments) = 'array' and jsonb_array_length(attachments) <= 4),
  accepted_reply_id uuid,
  is_pinned        boolean not null default false,
  is_locked        boolean not null default false,
  is_hidden        boolean not null default false,
  reply_count      int not null default 0,
  last_activity_at timestamptz not null default now(),
  created_at       timestamptz not null default now()
);
create index if not exists forum_topics_activity_idx on public.forum_topics (is_pinned desc, last_activity_at desc);
create index if not exists forum_topics_author_idx on public.forum_topics (author_id, created_at);

create table if not exists public.forum_replies (
  id          uuid primary key default gen_random_uuid(),
  topic_id    uuid not null references public.forum_topics (id) on delete cascade,
  author_id   uuid not null references public.profiles (id) on delete cascade,
  author_name text not null default '',
  author_team text not null default '',
  author_city text not null default '',
  body        text not null default '' check (char_length(body) <= 4000),
  attachments jsonb not null default '[]'::jsonb
              check (jsonb_typeof(attachments) = 'array' and jsonb_array_length(attachments) <= 4),
  created_at  timestamptz not null default now(),
  constraint forum_replies_content_check check (char_length(btrim(body)) > 0 or jsonb_array_length(attachments) > 0)
);
create index if not exists forum_replies_topic_idx on public.forum_replies (topic_id, created_at);
create index if not exists forum_replies_author_idx on public.forum_replies (author_id, created_at);

do $$ begin
  alter table public.forum_topics
    add constraint forum_topics_accepted_fk foreign key (accepted_reply_id)
    references public.forum_replies (id) on delete set null;
exception when duplicate_object then null; end $$;

-- ---------- helpers -------------------------------------------------------------
create or replace function public.can_see_topic(topic uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.forum_topics t
    where t.id = topic and (not t.is_hidden or t.author_id = auth.uid() or public.is_admin())
  );
$$;

create or replace function public.forum_check_attachments(items jsonb)
returns void language plpgsql stable as $$
declare item jsonb; prefix text := auth.uid()::text || '/';
begin
  for item in select * from jsonb_array_elements(coalesce(items, '[]'::jsonb)) loop
    if left(item ->> 'path', length(prefix)) <> prefix or (item ->> 'kind') not in ('image', 'video') then
      raise exception 'Invalid attachment';
    end if;
  end loop;
end;
$$;

-- ---------- triggers ------------------------------------------------------------
create or replace function public.forum_topics_before_write()
returns trigger language plpgsql security definer set search_path = public as $$
declare me public.profiles;
begin
  if tg_op = 'INSERT' then
    if not public.is_admin() and (
      select count(*) from public.forum_topics where author_id = auth.uid() and created_at > now() - interval '1 day'
    ) >= 5 then
      raise exception 'Limit reached: 5 new topics per day';
    end if;
    perform public.forum_check_attachments(new.attachments);
    select * into me from public.profiles where id = auth.uid();
    new.author_id        := auth.uid();
    new.author_name      := coalesce(me.full_name, '');
    new.author_team      := coalesce(me.team_name, '');
    new.author_city      := coalesce(me.city_region, '');
    new.title            := btrim(new.title);
    new.accepted_reply_id := null;
    new.is_pinned        := false;
    new.is_locked        := false;
    new.is_hidden        := false;
    new.reply_count      := 0;
    new.created_at       := now();
    new.last_activity_at := now();
  else
    -- Only admins moderate; the topic author may only pick the best answer.
    if not public.is_admin() then
      new.is_pinned := old.is_pinned;
      new.is_locked := old.is_locked;
      new.is_hidden := old.is_hidden;
    end if;
    if new.accepted_reply_id is not null and not exists (
      select 1 from public.forum_replies where id = new.accepted_reply_id and topic_id = new.id
    ) then
      raise exception 'The answer must be a reply in this topic';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists forum_topics_before_write on public.forum_topics;
create trigger forum_topics_before_write
  before insert or update on public.forum_topics
  for each row execute function public.forum_topics_before_write();

create or replace function public.forum_replies_before_insert()
returns trigger language plpgsql security definer set search_path = public as $$
declare me public.profiles; topic public.forum_topics;
begin
  select * into topic from public.forum_topics where id = new.topic_id;
  if not found then raise exception 'Topic not found'; end if;
  if topic.is_locked and not public.is_admin() then raise exception 'This topic is closed'; end if;
  if not public.is_admin() and (
    select count(*) from public.forum_replies where author_id = auth.uid() and created_at > now() - interval '1 hour'
  ) >= 30 then
    raise exception 'Limit reached: 30 replies per hour';
  end if;
  perform public.forum_check_attachments(new.attachments);
  select * into me from public.profiles where id = auth.uid();
  new.author_id   := auth.uid();
  new.author_name := coalesce(me.full_name, '');
  new.author_team := coalesce(me.team_name, '');
  new.author_city := coalesce(me.city_region, '');
  new.created_at  := now();
  return new;
end;
$$;

drop trigger if exists forum_replies_before_insert on public.forum_replies;
create trigger forum_replies_before_insert
  before insert on public.forum_replies
  for each row execute function public.forum_replies_before_insert();

-- keep reply_count and last_activity_at in sync
create or replace function public.forum_replies_after_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update public.forum_topics set reply_count = reply_count + 1, last_activity_at = now() where id = new.topic_id;
  else
    update public.forum_topics set reply_count = greatest(reply_count - 1, 0) where id = old.topic_id;
  end if;
  return null;
end;
$$;

drop trigger if exists forum_replies_after_change on public.forum_replies;
create trigger forum_replies_after_change
  after insert or delete on public.forum_replies
  for each row execute function public.forum_replies_after_change();

-- ---------- privileges ------------------------------------------------------------
revoke all on public.forum_topics, public.forum_replies from anon;
revoke update on public.forum_topics, public.forum_replies from authenticated;
grant select, insert, delete on public.forum_topics, public.forum_replies to authenticated;
grant update (accepted_reply_id, is_pinned, is_locked, is_hidden) on public.forum_topics to authenticated;
grant all on public.forum_topics, public.forum_replies to service_role;
grant execute on function public.can_see_topic(uuid) to authenticated;

-- ---------- Row Level Security ----------------------------------------------------
alter table public.forum_topics  enable row level security;
alter table public.forum_replies enable row level security;

drop policy if exists "forum topics: read" on public.forum_topics;
create policy "forum topics: read" on public.forum_topics
  for select to authenticated
  using (not is_hidden or author_id = auth.uid() or public.is_admin());

drop policy if exists "forum topics: create" on public.forum_topics;
create policy "forum topics: create" on public.forum_topics
  for insert to authenticated
  with check (author_id = auth.uid());

drop policy if exists "forum topics: author or admin update" on public.forum_topics;
create policy "forum topics: author or admin update" on public.forum_topics
  for update to authenticated
  using (author_id = auth.uid() or public.is_admin())
  with check (author_id = auth.uid() or public.is_admin());

drop policy if exists "forum topics: author or admin delete" on public.forum_topics;
create policy "forum topics: author or admin delete" on public.forum_topics
  for delete to authenticated
  using (author_id = auth.uid() or public.is_admin());

drop policy if exists "forum replies: read" on public.forum_replies;
create policy "forum replies: read" on public.forum_replies
  for select to authenticated
  using (public.can_see_topic(topic_id));

drop policy if exists "forum replies: create" on public.forum_replies;
create policy "forum replies: create" on public.forum_replies
  for insert to authenticated
  with check (author_id = auth.uid() and public.can_see_topic(topic_id));

drop policy if exists "forum replies: author or admin delete" on public.forum_replies;
create policy "forum replies: author or admin delete" on public.forum_replies
  for delete to authenticated
  using (author_id = auth.uid() or public.is_admin());

-- ---------- Storage: forum-media bucket ------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'forum-media', 'forum-media', false, 52428800,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'video/mp4', 'video/quicktime', 'video/webm']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Files live under <user_id>/<uuid>-<name>. Every signed-in user may view forum media.
drop policy if exists "forum-media: upload own" on storage.objects;
create policy "forum-media: upload own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'forum-media' and split_part(name, '/', 1) = auth.uid()::text);

drop policy if exists "forum-media: read" on storage.objects;
create policy "forum-media: read" on storage.objects
  for select to authenticated
  using (bucket_id = 'forum-media');

drop policy if exists "forum-media: delete own or admin" on storage.objects;
create policy "forum-media: delete own or admin" on storage.objects
  for delete to authenticated
  using (bucket_id = 'forum-media' and (split_part(name, '/', 1) = auth.uid()::text or public.is_admin()));
