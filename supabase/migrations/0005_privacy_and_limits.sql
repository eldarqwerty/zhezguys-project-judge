-- ============================================================================
-- Privacy and abuse limits.
-- Run AFTER 0004_forum.sql, in Supabase Dashboard → SQL Editor. Safe to re-run.
--   • delete_my_account(): a user deletes their own account and everything
--     linked to it (profiles → evaluations → publications → requests, comments
--     cascade). Files are removed by the site through the Storage API first.
--   • Rate limits for Library access requests and project comments
--     (the Forum has its own limits in 0004_forum.sql). Admins are exempt.
-- ============================================================================

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  -- Cascades through profiles to all of the user's rows.
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ---------- rate limits -----------------------------------------------------------
create or replace function public.limit_access_requests()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() and (
    select count(*) from public.access_requests
    where requester_id = auth.uid() and created_at > now() - interval '1 day'
  ) >= 20 then
    raise exception 'Limit reached: 20 access requests per day';
  end if;
  return new;
end;
$$;

drop trigger if exists limit_access_requests on public.access_requests;
create trigger limit_access_requests
  before insert on public.access_requests
  for each row execute function public.limit_access_requests();

create or replace function public.limit_comments()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() and (
    select count(*) from public.publication_comments
    where author_id = auth.uid() and created_at > now() - interval '1 hour'
  ) >= 60 then
    raise exception 'Limit reached: 60 comments per hour';
  end if;
  return new;
end;
$$;

drop trigger if exists limit_comments on public.publication_comments;
create trigger limit_comments
  before insert on public.publication_comments
  for each row execute function public.limit_comments();
