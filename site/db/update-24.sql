-- ============================================================================
-- לדעת · update 24: silent removal of threads and private spaces (forums and chats), by the management
-- Moshe: "מחיקת שרשורים... בלי שיראו שהם נמחקו, שזה פשוט יעלם"
--   A removed item keeps its rows; it is only marked (deleted_at, deleted_by).
--   From then on no member can read it, not even through the API: the thread, its posts, a removed
--   space with everything in it, and every notification that points to them. The emails skip them too.
--   The management sees only a short list (admin_hidden) and can bring an item back (admin_hide ... false).
-- Undo: update-24-revert.sql
-- ============================================================================

alter table public.threads add column if not exists deleted_at timestamptz, add column if not exists deleted_by uuid references public.profiles(id);
alter table public.spaces add column if not exists deleted_at timestamptz, add column if not exists deleted_by uuid references public.profiles(id);

create or replace function public.thread_hidden(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from threads th where th.id = t and th.deleted_at is not null);
$$;
create or replace function public.space_hidden(s uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from spaces sp where sp.id = s and sp.deleted_at is not null);
$$;
-- a notification points to a removed item when its thread or its space was removed
create or replace function public.note_hidden(target jsonb) returns boolean
language sql stable security definer set search_path = public as $$
  select (coalesce(target->>'t', '') ~ '^[0-9a-f-]{36}$' and public.thread_hidden((target->>'t')::uuid))
      or (coalesce(target->>'s', '') ~ '^[0-9a-f-]{36}$' and public.space_hidden((target->>'s')::uuid));
$$;

-- a removed space is seen by no one (this also closes its threads, posts and files)
create or replace function public.can_see_space(s uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_member() and exists (
    select 1 from spaces sp
    where sp.id = s and sp.deleted_at is null and (
      sp.is_public
      or exists (select 1 from space_members m where m.space_id = sp.id and m.member_id = auth.uid())
      or (sp.fixed and exists (select 1 from profiles p where p.id = auth.uid() and p.is_inner))
    ));
$$;

-- restrictive: added on top of the existing rules, for everyone, the management included
drop policy if exists "removed threads are hidden" on public.threads;
create policy "removed threads are hidden" on public.threads as restrictive for select using (deleted_at is null);
drop policy if exists "posts of removed threads are hidden" on public.posts;
create policy "posts of removed threads are hidden" on public.posts as restrictive for select using (thread_id is null or not public.thread_hidden(thread_id));
drop policy if exists "notes of removed items are hidden" on public.notifications;
create policy "notes of removed items are hidden" on public.notifications as restrictive for select using (not public.note_hidden(target));

-- the emails: a notification about a removed item is never sent
create or replace function public.note_visible_to(m uuid, target jsonb) returns boolean
language sql stable security definer set search_path = public as $$
  select (case
    when coalesce(target->>'ev', '') ~ '^[0-9a-f-]{36}$' then exists (
      select 1 from events ev where ev.id = (target->>'ev')::uuid
        and (ev.invited is null or ev.created_by = m or m = any(ev.invited)))
    when coalesce(target->>'s', '') ~ '^[0-9a-f-]{36}$' then exists (
      select 1 from spaces sp where sp.id = (target->>'s')::uuid and (
        sp.is_public
        or exists (select 1 from space_members sm where sm.space_id = sp.id and sm.member_id = m)
        or (sp.fixed and exists (select 1 from profiles p where p.id = m and p.is_inner))))
    else false end) and not public.note_hidden(target);
$$;

-- remove or bring back: the management only. kind 'thread' (any forum) or 'space' (a private forum or chat)
create or replace function public.admin_hide(kind text, target uuid, hide boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'רק הנהלת בית המדרש יכולה למחוק'; end if;
  if kind = 'thread' then
    update threads set deleted_at = case when hide then now() end, deleted_by = case when hide then auth.uid() end where id = target;
  elsif kind = 'space' then
    update spaces set deleted_at = case when hide then now() end, deleted_by = case when hide then auth.uid() end
      where id = target and not is_public and not fixed;
  else raise exception 'סוג לא מוכר';
  end if;
  if not found then raise exception 'לא נמצא'; end if;
end $$;

-- the short list in the management screen: what was removed, by whom, and when
create or replace function public.admin_hidden()
returns table (kind text, id uuid, title text, space_id uuid, space_name text, space_kind text, members uuid[], deleted_at timestamptz, deleted_by uuid)
language sql stable security definer set search_path = public as $$
  select * from (
    select 'thread'::text, t.id, t.title, t.space_id, sp.name, sp.kind, null::uuid[], t.deleted_at, t.deleted_by
      from threads t join spaces sp on sp.id = t.space_id where t.deleted_at is not null and public.is_admin()
    union all
    select 'space'::text, sp.id, sp.name, sp.id, sp.name, sp.kind, array(select m.member_id from space_members m where m.space_id = sp.id), sp.deleted_at, sp.deleted_by
      from spaces sp where sp.deleted_at is not null and public.is_admin()
  ) x order by 8 desc;
$$;

revoke all on function public.admin_hide(text, uuid, boolean) from public, anon;
revoke all on function public.admin_hidden() from public, anon;
grant execute on function public.admin_hide(text, uuid, boolean) to authenticated;
grant execute on function public.admin_hidden() to authenticated;
revoke all on function public.note_visible_to(uuid, jsonb) from public, anon, authenticated;

-- the weekly summary: the thread itself is checked too, so a removed thread is never among the busiest
CREATE OR REPLACE FUNCTION public.mail_claim(key text, mode text, member uuid DEFAULT NULL::uuid)
 RETURNS TABLE(member_id uuid, email text, name text, title text, kind text, prev timestamp with time zone, notes jsonb, hot jsonb)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare
  room int;
begin
  if key is null or key <> (select decrypted_secret from vault.decrypted_secrets where name = 'mail_hook_key') then
    raise exception 'bad key';
  end if;
  insert into mail_state (member_id, last_mailed_at, last_tag_at)
    select p.id, p.joined_at, p.joined_at from profiles p on conflict do nothing;
  room := 95 - coalesce((select n from mail_count where day = (now() at time zone 'Asia/Jerusalem')::date), 0);
  if room <= 0 then return; end if;

  create temp table if not exists pg_temp.claim (
    member_id uuid, email text, name text, title text, kind text, prev timestamptz, notes jsonb, hot jsonb) on commit drop;
  truncate pg_temp.claim;

  with pr as (
    select p.id, p.email, p.name, p.title, ms.last_mailed_at, ms.last_tag_at, ms.last_weekly_at,
      coalesce(p.prefs->>'freq', 'day') as freq,
      coalesce((p.prefs->>'tagMail')::boolean, true) as tag_mail,
      coalesce((p.prefs->>'weekly')::boolean, true) as weekly
    from profiles p join mail_state ms on ms.member_id = p.id
    where p.email not like '%.invalid'
      and (member is null or p.id = member)
      and not exists (select 1 from auth.users u where u.id = p.id and u.banned_until > now())
  ),
  -- the updates email: everything since the last one, except tags already sent on their own
  upd as (
    select pr.id, 'updates'::text as kind, pr.last_mailed_at as prev,
      (select jsonb_agg(jsonb_build_object('id', n.id, 'text', n.text, 'kind', n.kind, 'ts', n.created_at) order by n.created_at desc)
         from notifications n
        where n.to_member = pr.id and n.created_at > pr.last_mailed_at and n.created_at <= now()
          and not (n.kind = 'tag' and pr.tag_mail and pr.freq <> 'now')
          and note_visible_to(pr.id, n.target)) as notes
    from pr
    where (mode = 'now' and pr.freq = 'now' and pr.last_mailed_at < now() - interval '1 minute')
       or (mode = 'day' and pr.freq = 'day')
       or (mode = 'week' and pr.freq = 'week')
       or (mode = 'test')
  ),
  -- a tag on its own, for members who want tags at once but the rest later
  tg as (
    select pr.id, 'tag'::text as kind, pr.last_tag_at as prev,
      (select jsonb_agg(jsonb_build_object('id', n.id, 'text', n.text, 'kind', n.kind, 'ts', n.created_at) order by n.created_at desc)
         from notifications n
        where n.to_member = pr.id and n.kind = 'tag' and n.created_at > pr.last_tag_at and n.created_at <= now()
          and note_visible_to(pr.id, n.target)) as notes
    from pr
    where mode = 'now' and pr.tag_mail and pr.freq <> 'now' and pr.last_tag_at < now() - interval '1 minute'
  ),
  -- the weekly summary: the busiest threads of the week in spaces the member can see
  wk as (
    select pr.id, 'weekly'::text as kind, pr.last_weekly_at as prev,
      (select jsonb_agg(h order by (h->>'n')::int desc) from (
         select jsonb_build_object('t', t.id, 'title', t.title, 'n', count(*)) as h
           from posts po join threads t on t.id = po.thread_id
          where po.created_at > now() - interval '7 days' and not po.deleted
            and note_visible_to(pr.id, jsonb_build_object('s', t.space_id, 't', t.id))
          group by t.id, t.title order by count(*) desc limit 3) x) as hot
    from pr
    where mode = 'week' and pr.weekly and (pr.last_weekly_at is null or pr.last_weekly_at < now() - interval '6 days')
  )
  insert into pg_temp.claim
  select pr.id, pr.email, pr.name, pr.title, x.kind, x.prev, x.notes, x.hot
  from (
    select id, kind, prev, notes, null::jsonb as hot from upd where notes is not null or mode = 'test'
    union all select id, kind, prev, notes, null from tg where notes is not null
    union all select id, kind, prev, null, hot from wk where hot is not null
  ) x join pr on pr.id = x.id
  limit room;

  -- move the cursors only for what is about to be sent
  update mail_state s set last_mailed_at = now() from pg_temp.claim c where c.member_id = s.member_id and c.kind = 'updates' and mode <> 'test';
  update mail_state s set last_tag_at = now() from pg_temp.claim c where c.member_id = s.member_id and c.kind = 'tag';
  update mail_state s set last_weekly_at = now() from pg_temp.claim c where c.member_id = s.member_id and c.kind = 'weekly';
  insert into mail_count (day, n) select (now() at time zone 'Asia/Jerusalem')::date, count(*) from pg_temp.claim having count(*) > 0
    on conflict (day) do update set n = mail_count.n + excluded.n;

  return query select * from pg_temp.claim;
end $function$;
