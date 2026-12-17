-- update-276 (ייבוא תשובה, 17.12.2026): שרשור שיובא מבחוץ (משה: ״שרשור ישן מקבוצת המייל, יובא לאתר״).
-- 1. threads.imported: טקסט השורה השקטה בראש הדיון (null = דיון רגיל). נכתב רק מהשרת (site/tools/import-thread.js), חבר לא יכול לשנות אותו.
-- 2. ״לא נקרא״ בדיון כזה לא תלוי בגיל ההודעות ובתאריך ההצטרפות של החבר: ההודעות נושאות את התאריך המקורי (ספטמבר), שהוא לפני חלון 90 הימים
--    ולפני שהחברים הצטרפו, ובלי השינוי הזה הדיון היה מופיע כנקרא אצל כולם. unread_counts כמו ב-update-245, עם החריג הזה.
-- 3. before_join_threads לא מציעה דיון כזה בשקט (הוא ״חדש״ לכולם). threads_active_since מחזירה אותו בכניסה, כדי שיופיע ברשימה.
-- בטוח להריץ שוב. ביטול: update-276-revert.sql.
-- privacy: הנראות לא משתנה. unread_counts ו-before_join_threads הן ההעתק של update-245 שבחי (הושוו מילה במילה), עם אותו סינון של מקומות
--   (חברות במקום, לנשואים, מחוק). החריג של imported משנה רק את חלון הזמן (90 יום ותאריך ההצטרפות), לא את מי רואה מה. threads_active_since
--   היא security invoker, ולכן ה-RLS של threads חל עליה כמו קודם.
-- privacy-test: site/tools/tests/privacy-leaks.js, functions(): קוראת לכל פונקציה stable שמותרת ל-authenticated ול-anon, כרווק וכאורח, ובודקת
--   שלא חוזר תוכן מהמקומות הסגורים; שלוש הפונקציות האלה בתוכה. נבדק גם באתר הניסיון: חבר שאינו בפורום לא רואה את הדיון המיובא ולא סופר אותו.
alter table public.threads add column if not exists imported text;

create or replace function public.threads_imported_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  -- חבר מחובר (auth.uid() קיים) לא קובע ולא משנה את השדה; השרת וה-SQL (בלי חבר) כן
  if (select auth.uid()) is not null then
    if tg_op = 'INSERT' then new.imported := null; else new.imported := old.imported; end if;
  end if;
  return new;
end $$;
drop trigger if exists threads_imported_guard on public.threads;
create trigger threads_imported_guard before insert or update on public.threads for each row execute function public.threads_imported_guard();

create or replace function public.threads_active_since(since timestamptz) returns setof public.threads
language sql stable security invoker as $$
  select t.* from public.threads t
  where t.created_at >= since or t.pinned or t.imported is not null
     or exists (select 1 from public.posts p where p.thread_id = t.id and p.created_at >= since)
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
     and th.imported is null
     and not exists (select 1 from public.reads r where r.member_id = (select id from me) and r.key = 't:' || th.id)
   order by 5 desc, th.created_at desc
   limit 500
$$;
revoke execute on function public.before_join_threads() from public, anon;
grant execute on function public.before_join_threads() to authenticated;
select 'עדכון 276 הותקן: שרשור מיובא' as status;
