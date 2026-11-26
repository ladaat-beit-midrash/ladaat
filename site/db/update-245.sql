-- update-245 (המנהל, 26.11.2026): ״חדש״ הוא רק מה שנכתב מאז שהחבר הצטרף (משה: ״לכל ההודעות שלא נקראו, זה יהיה רק להודעות שמאז שהוא נכנס ואילך״).
-- unread_counts כמו ב-update-145, עם שינוי אחד: ההודעות נספרות רק מתאריך ההצטרפות של החבר (profiles.joined_at). חבר ותיק לא מרגיש שינוי,
-- כי כל מה שנכתב נכתב אחרי שהצטרף. מה שנכתב לפני שחבר חדש הצטרף מוצג אצלו בשקט, ב״מה שנלמד לפני שהצטרפת״, בלי ספירה.
-- בטוח להריץ שוב. ביטול: update-245-revert.sql (מחזיר את הגרסה של update-145).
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
    select p.thread_id, p.space_id, p.created_at
      from public.posts p join sp on sp.id = p.space_id
     where p.created_at > now() - interval '90 days' and p.hidden_at is null and not coalesce(p.deleted, false)
       and p.author is distinct from (select id from me)
       and (p.thread_id is null or p.thread_id in (select id from okth))),
  rd as (select r.key, r.read_at from public.reads r where r.member_id = (select id from me))
  select 't:' || r.thread_id, count(*)::int
    from recent r left join rd on rd.key = 't:' || r.thread_id
   where r.thread_id is not null and r.created_at > greatest(coalesce(rd.read_at, '-infinity'), coalesce((select joined_at from me), '-infinity'))
   group by r.thread_id
  union all
  select 's:' || r.space_id, count(*)::int
    from recent r join sp on sp.id = r.space_id and sp.kind = 'chat'
    left join rd on rd.key = 's:' || r.space_id
   where r.thread_id is null and r.created_at > greatest(coalesce(rd.read_at, '-infinity'), coalesce((select joined_at from me), '-infinity'))
   group by r.space_id
  union all
  select 'me', count(*)::int from (
    select 1 from public.posts p join sp on sp.id = p.space_id
     where p.author = (select id from me) and p.hidden_at is null
       and (p.thread_id is null or p.thread_id in (select id from okth))
     limit 100) x
$$;
revoke execute on function public.unread_counts() from public, anon;
grant execute on function public.unread_counts() to authenticated;

-- the discussions from before the member joined that he never opened, as he may see them (the same partition as unread_counts):
-- the home page offers them quietly in "מה שנלמד לפני שהצטרפת". Empty for a member who joined at the start
create or replace function public.before_join_threads() returns table (id uuid, space_id uuid, title text, tags text[], n int, created_at timestamptz)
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
       and not exists (select 1 from wedtags where wedtags.name = any(coalesce(th.tags, '{}'))))
  select th.id, th.space_id, th.title, coalesce(th.tags, '{}'), (select count(*)::int from public.posts p where p.thread_id = th.id and p.hidden_at is null and not coalesce(p.deleted, false)), th.created_at
    from public.threads th join okth on okth.id = th.id join sp on sp.id = th.space_id and sp.kind = 'forum'
   where th.created_at < (select joined_at from me)
     and coalesce(th.kind, 'thread') <> 'inspiration'
     and not exists (select 1 from public.reads r where r.member_id = (select id from me) and r.key = 't:' || th.id)
   order by 5 desc, th.created_at desc
   limit 60
$$;
revoke execute on function public.before_join_threads() from public, anon;
grant execute on function public.before_join_threads() to authenticated;
select 'עדכון 245 הותקן: ״חדש״ רק מאז ההצטרפות' as status;
