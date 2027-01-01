-- update-304 (1.1.2027, Moshe: "הערות שוליים נספרות ומופיעות כהודעות חדשות?" / "לתקן עכשיו"): a new margin note itself counts as an unread message
-- of its discussion, and brings the discussion up as active, as a reply on a margin note does since update-298. Only for whoever sees the discussion
-- (the same okth and RLS), never for the note's own writer.
-- privacy: no new table, column or read rule; security invoker as before, so the RLS of threads and margin_notes applies. Returns counts only.
-- privacy-test: site/tools/tests/privacy-leaks.js (unread_counts, as update-298)
-- privacy-review: המנהל, 1.1.2027
create or replace function public.threads_active_since(since timestamptz) returns setof public.threads
language sql stable security invoker as $$
  select t.* from public.threads t
  where t.created_at >= since or t.pinned or t.imported is not null
     or exists (select 1 from public.posts p where p.thread_id = t.id and p.created_at >= since)
     or exists (select 1 from public.margin_note_replies r join public.margin_notes mn on mn.id = r.note_id
                  join public.posts p on p.id = mn.post_id where p.thread_id = t.id and r.created_at >= since)
     or exists (select 1 from public.margin_notes mn join public.posts p on p.id = mn.post_id where p.thread_id = t.id and mn.created_at >= since)
$$;
revoke execute on function public.threads_active_since(timestamptz) from public, anon;
grant execute on function public.threads_active_since(timestamptz) to authenticated;

create or replace function public.unread_counts() returns table (k text, n int)
language sql stable security definer set search_path = public as $$
  with me as (
    select p.id, p.joined_at, coalesce(p.is_admin, false) as admin, p.is_inner as inner_circle,
           coalesce(p.is_admin, false) or exists (select 1 from public.member_marital x where x.member_id = p.id and x.married) as married
      from public.profiles p where p.id = auth.uid() and p.removed_at is null),
  sp as (
    select s.id, s.kind from public.spaces s, me
     where s.deleted_at is null
       and (not s.married_only or me.married)
       and (s.is_public
            or exists (select 1 from public.space_members m where m.space_id = s.id and m.member_id = me.id)
            or (s.fixed and coalesce(me.inner_circle, false)))),
  closed as (
    select c.name from public.categories c, me
     where not me.admin and c.restricted
       and not exists (select 1 from public.tag_access a where a.tag = c.name and a.member_id = me.id)),
  wedtags as (select c.name from public.categories c, me where not me.admin and not me.married and c.married_only),
  okth as (
    select th.id from public.threads th join sp on sp.id = th.space_id
     where th.deleted_at is null
       and not exists (select 1 from closed where closed.name = any(coalesce(th.tags, '{}')))
       and not exists (select 1 from wedtags where wedtags.name = any(coalesce(th.tags, '{}')))),
  recent as (
    select p.thread_id, p.space_id, p.created_at, coalesce(p.thread_id in (select i.id from public.threads i where i.imported is not null), false) as imp
      from public.posts p join sp on sp.id = p.space_id
     where (p.created_at > now() - interval '90 days' or p.thread_id in (select i.id from public.threads i where i.imported is not null)) and p.hidden_at is null and not coalesce(p.deleted, false)
       and p.author is distinct from (select id from me)
       and (p.thread_id is null or p.thread_id in (select id from okth))),
  rd as (select r.key, r.read_at from public.reads r where r.member_id = (select id from me))
  select 't:' || r.thread_id, count(*)::int
    from recent r left join rd on rd.key = 't:' || r.thread_id
   where r.thread_id is not null and r.created_at > greatest(coalesce(rd.read_at, '-infinity'), case when r.imp then '-infinity'::timestamptz else coalesce((select joined_at from me), '-infinity') end)
   group by r.thread_id
  union all
  select 's:' || r.space_id, count(*)::int
    from recent r join sp on sp.id = r.space_id and sp.kind = 'chat'
    left join rd on rd.key = 's:' || r.space_id
   where r.thread_id is null and r.created_at > greatest(coalesce(rd.read_at, '-infinity'), case when r.imp then '-infinity'::timestamptz else coalesce((select joined_at from me), '-infinity') end)
   group by r.space_id
  union all
  -- unread replies on margin notes, a count of their own for each discussion: the page adds them to the discussion's messages
  select 'm:' || p.thread_id, count(*)::int
    from (select r.note_id, r.author, r.created_at from public.margin_note_replies r
          union all select mn0.id, mn0.author, mn0.created_at from public.margin_notes mn0) r
    join public.margin_notes mn on mn.id = r.note_id
    join public.posts p on p.id = mn.post_id and p.hidden_at is null and not coalesce(p.deleted, false)
    join okth on okth.id = p.thread_id
    join public.threads th on th.id = p.thread_id
    left join rd on rd.key = 't:' || p.thread_id
   where r.author is distinct from (select id from me)
     and (r.created_at > now() - interval '90 days' or th.imported is not null)
     and r.created_at > greatest(coalesce(rd.read_at, '-infinity'), case when th.imported is not null then '-infinity'::timestamptz else coalesce((select joined_at from me), '-infinity') end)
   group by p.thread_id
  union all
  select 'me', count(*)::int from (
    select 1 from public.posts p join sp on sp.id = p.space_id
     where p.author = (select id from me) and p.hidden_at is null
       and (p.thread_id is null or p.thread_id in (select id from okth))
     limit 100) x
$$;
revoke execute on function public.unread_counts() from public, anon;
grant execute on function public.unread_counts() to authenticated;
select 'עדכון 298 הותקן: תשובות בהערות שוליים נספרות' as status;
