-- update-185 (load-sec, 18.11.2026): reading rules that hold at 500 members and a year of messages.
-- The load test on staging (500 members, 132,000 messages) found that the reading rules of posts, threads, reactions, spaces and
-- space_members call a function on EVERY row: can_see_space(space_id), sees_thread(thread_id), thread_hidden(thread_id).
-- A member's sign-in reads the last 90 days (about 33,000 messages at that size): 34 seconds of database time, past the 8-second limit,
-- so the sign-in failed, and reactions_since failed with it.
-- Here the same rules are asked once per query instead of once per row: "the places I may see", "the discussions closed to me" and
-- "the deleted discussions" are each worked out once, and every row is only looked up in that list.
-- WHO SEES WHAT DOES NOT CHANGE: the lists use the very same conditions as can_see_space and tags_open_to (married-only places and
-- tags, closed tags and tag_access, the inner circle, removed members). The old functions stay as they are; other rules still use them.
-- Undo: update-185-revert.sql

-- the places this member may see: can_see_space, for every place at once
create or replace function private.visible_spaces() returns setof uuid
language sql stable security definer set search_path = public as $$
  with me as (
    select p.id, coalesce(p.is_inner, false) as inner_circle, public.married_ok(p.id) as married
      from profiles p where p.id = auth.uid() and p.removed_at is null)
  select sp.id from spaces sp, me
   where sp.deleted_at is null
     and (not sp.married_only or me.married)
     and (sp.is_public
          or exists (select 1 from space_members m where m.space_id = sp.id and m.member_id = me.id)
          or (sp.fixed and me.inner_circle));
$$;

-- the tags closed to this member: tags_open_to, as a list (the management has none closed)
create or replace function private.closed_tags() returns text[]
language sql stable security definer set search_path = public as $$
  select case when coalesce((select p.is_admin from profiles p where p.id = auth.uid()), false) then '{}'::text[]
    else coalesce(array(
      select c.name from categories c
       where c.restricted and not exists (select 1 from tag_access a where a.tag = c.name and a.member_id = auth.uid())
      union
      select c.name from categories c where c.married_only and not public.married_ok(auth.uid())), '{}'::text[]) end;
$$;

-- the discussions closed to this member by their tags (sees_thread), and the deleted ones (thread_hidden)
create or replace function private.closed_threads() returns setof uuid
language sql stable security definer set search_path = public as $$
  -- the closed list is worked out once (a scalar sub-select), not once per discussion
  select th.id from threads th
   where th.tags <> '{}'::text[] and th.tags && (select private.closed_tags());
$$;
create or replace function private.deleted_threads() returns setof uuid
language sql stable security definer set search_path = public as $$
  select th.id from threads th where th.deleted_at is not null;
$$;

revoke all on function private.visible_spaces(), private.closed_tags(), private.closed_threads(), private.deleted_threads() from public, anon;
grant execute on function private.visible_spaces(), private.closed_tags(), private.closed_threads(), private.deleted_threads() to authenticated;

alter policy "see posts" on public.posts using (space_id in (select private.visible_spaces()));
alter policy "closed tags hide posts" on public.posts using (thread_id is null or thread_id not in (select private.closed_threads()));
alter policy "posts of removed threads are hidden" on public.posts using (thread_id is null or thread_id not in (select private.deleted_threads()));

alter policy "see threads" on public.threads using (space_id in (select private.visible_spaces()));
alter policy "closed tags hide threads" on public.threads using (not (coalesce(tags, '{}'::text[]) && (select private.closed_tags())));

alter policy "see reactions" on public.reactions using (exists (select 1 from posts p where p.id = reactions.post_id and p.space_id in (select private.visible_spaces())));

alter policy "see who is in my spaces" on public.space_members using (space_id in (select private.visible_spaces()));

alter policy "see own spaces" on public.spaces using (id in (select private.visible_spaces())
  or (owner = (select auth.uid()) and deleted_at is null and private.marks_ok(married_only)));

-- "בית המדרש במבט" (glance_stats) is the same answer for every member, and the home page asks it every 30 seconds per member.
-- At a year of messages it takes 4.6 seconds alone, and 9-12 under load, past the 8-second limit: it fails for everyone.
-- Now the database works it out every 3 minutes by itself (pg_cron, glance-refresh) and keeps it; a member reads the kept answer at once.
-- Without a kept answer, or one older than 15 minutes (the job stopped), the member works it out as before.
-- The counting itself is not copied or changed: the existing function is moved aside (private.glance_compute) as it is.
create table if not exists private.glance_cache (id int primary key, at timestamptz not null, data jsonb not null);
revoke all on private.glance_cache from public, anon, authenticated;
do $$ begin
  if not exists (select 1 from pg_proc where proname = 'glance_compute' and pronamespace = 'private'::regnamespace) then
    alter function public.glance_stats() rename to glance_compute;
    alter function public.glance_compute() set schema private;
  end if;
end $$;
revoke all on function private.glance_compute() from public, anon, authenticated;
-- the counting asks "is this a member?" first: the job has no member, so it asks as the first active admin (the answer is the same for all)
create or replace function private.glance_refresh() returns void
language plpgsql security definer set search_path = public as $$
declare who uuid := (select p.id from profiles p where p.is_admin and p.removed_at is null order by p.joined_at limit 1);
begin
  if who is null or not pg_try_advisory_xact_lock(hashtext('glance_stats')) then return; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', who, 'role', 'authenticated')::text, true);
  insert into private.glance_cache (id, at, data) values (1, now(), private.glance_compute())
    on conflict (id) do update set at = excluded.at, data = excluded.data;
end $$;
revoke all on function private.glance_refresh() from public, anon, authenticated;
create or replace function public.glance_stats() returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare c private.glance_cache;
begin
  if not public.is_member() then raise exception 'רק חברי בית המדרש'; end if;
  select * into c from private.glance_cache where id = 1;
  if c.id is not null and c.at > now() - interval '15 minutes' then return c.data; end if;
  c.data := private.glance_compute();
  if pg_try_advisory_xact_lock(hashtext('glance_stats')) then
    insert into private.glance_cache (id, at, data) values (1, now(), c.data) on conflict (id) do update set at = excluded.at, data = excluded.data;
  end if;
  return c.data;
end $$;
revoke all on function public.glance_stats() from public, anon;
grant execute on function public.glance_stats() to authenticated;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('glance-refresh', '*/3 * * * *', 'select private.glance_refresh()');
  end if;
end $$;
select private.glance_refresh();
