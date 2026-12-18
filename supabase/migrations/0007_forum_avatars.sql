-- ============================================================================
-- Author avatars in the forum.
-- Run AFTER 0006_avatars_and_repeat.sql, in Supabase Dashboard → SQL Editor. Safe to re-run.
-- Profiles stay private: this function gives signed-in users only the avatar path of
-- the requested users (the avatars bucket is already readable by signed-in users).
-- ============================================================================

create or replace function public.author_avatars(ids uuid[])
returns table (id uuid, avatar_path text)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.avatar_path
  from public.profiles p
  where auth.uid() is not null
    and p.avatar_path is not null
    and p.id = any (ids[1:200]);
$$;

revoke all on function public.author_avatars(uuid[]) from public, anon;
grant execute on function public.author_avatars(uuid[]) to authenticated;
