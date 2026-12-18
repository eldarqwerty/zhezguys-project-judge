-- ============================================================================
-- Avatars and repeatable evaluations.
-- Run AFTER 0005_privacy_and_limits.sql, in Supabase Dashboard → SQL Editor. Safe to re-run.
--   • profiles.avatar_path + private "avatars" bucket (signed-in users can view,
--     each user writes only their own folder).
--   • evaluations.input_hash: the Edge Function returns the earlier report when the
--     same team sends exactly the same materials again.
-- ============================================================================

alter table public.profiles add column if not exists avatar_path text;
grant update (avatar_path) on public.profiles to authenticated;

-- An avatar must live in the user's own folder.
do $$ begin
  alter table public.profiles add constraint profiles_avatar_path_check
    check (avatar_path is null or split_part(avatar_path, '/', 1) = id::text);
exception when duplicate_object then null; end $$;

alter table public.evaluations add column if not exists input_hash text;
create index if not exists evaluations_user_hash_idx on public.evaluations (user_id, input_hash);

-- ---------- Storage: avatars --------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "avatars: read signed-in" on storage.objects;
create policy "avatars: read signed-in" on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars');

drop policy if exists "avatars: upload own" on storage.objects;
create policy "avatars: upload own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and split_part(name, '/', 1) = auth.uid()::text);

drop policy if exists "avatars: delete own" on storage.objects;
create policy "avatars: delete own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (split_part(name, '/', 1) = auth.uid()::text or public.is_admin()));
