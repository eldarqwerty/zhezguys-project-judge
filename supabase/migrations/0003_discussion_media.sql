-- ============================================================================
-- Discussion: replies and photo/video attachments.
-- Run AFTER 0002_library.sql, in Supabase Dashboard → SQL Editor. Safe to re-run.
-- ============================================================================

-- ---------- replies + attachments on comments --------------------------------
alter table public.publication_comments
  add column if not exists parent_id uuid references public.publication_comments (id) on delete cascade,
  add column if not exists attachments jsonb not null default '[]'::jsonb;

create index if not exists publication_comments_parent_idx on public.publication_comments (parent_id);

-- A comment may have only attachments and no text.
alter table public.publication_comments drop constraint if exists publication_comments_body_check;
alter table public.publication_comments drop constraint if exists publication_comments_content_check;
alter table public.publication_comments add constraint publication_comments_content_check check (
  char_length(body) <= 2000
  and jsonb_typeof(attachments) = 'array'
  and jsonb_array_length(attachments) <= 4
  and (char_length(btrim(body)) > 0 or jsonb_array_length(attachments) > 0)
);

-- Server-side checks on insert: replies stay in the same project and one level deep;
-- attachments must be files this user uploaded into this project's folder.
create or replace function public.comments_before_insert()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  me public.profiles;
  parent public.publication_comments;
  item jsonb;
  prefix text;
begin
  select * into me from public.profiles where id = auth.uid();
  new.author_id   := auth.uid();
  new.author_name := coalesce(me.full_name, '');
  new.author_team := coalesce(me.team_name, '');
  new.created_at  := now();

  if new.parent_id is not null then
    select * into parent from public.publication_comments where id = new.parent_id;
    if not found or parent.publication_id <> new.publication_id then
      raise exception 'Reply must belong to the same project';
    end if;
    -- keep threads one level deep: a reply to a reply attaches to the top comment
    new.parent_id := coalesce(parent.parent_id, parent.id);
  end if;

  prefix := new.publication_id::text || '/' || auth.uid()::text || '/';
  for item in select * from jsonb_array_elements(coalesce(new.attachments, '[]'::jsonb)) loop
    if left(item ->> 'path', length(prefix)) <> prefix or (item ->> 'kind') not in ('image', 'video') then
      raise exception 'Invalid attachment';
    end if;
  end loop;
  return new;
end;
$$;

-- ---------- Storage: comment-media bucket --------------------------------------
-- 50 MB is the largest single upload on Supabase's free plan.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'comment-media', 'comment-media', false, 52428800,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'video/mp4', 'video/quicktime', 'video/webm']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Files live under <publication_id>/<user_id>/<uuid>-<name>.
create or replace function public.can_view_comment_media(object_path text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  first text := split_part(object_path, '/', 1);
begin
  if first !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  return public.can_view_publication(first::uuid);
end;
$$;

create or replace function public.owns_publication_path(object_path text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  first text := split_part(object_path, '/', 1);
begin
  if first !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  return public.owns_publication(first::uuid) or public.is_admin();
end;
$$;

grant execute on function public.can_view_comment_media(text), public.owns_publication_path(text) to authenticated;

drop policy if exists "comment-media: upload with access" on storage.objects;
create policy "comment-media: upload with access" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'comment-media'
    and split_part(name, '/', 2) = auth.uid()::text
    and public.can_view_comment_media(name)
  );

drop policy if exists "comment-media: read with access" on storage.objects;
create policy "comment-media: read with access" on storage.objects
  for select to authenticated
  using (bucket_id = 'comment-media' and public.can_view_comment_media(name));

drop policy if exists "comment-media: delete own, owner or admin" on storage.objects;
create policy "comment-media: delete own, owner or admin" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'comment-media'
    and (split_part(name, '/', 2) = auth.uid()::text or public.owns_publication_path(name))
  );
