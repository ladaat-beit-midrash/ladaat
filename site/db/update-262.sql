-- update-262 (המנהל, 14.12.2026): ימי הנוכחות 15.11 עד 24.11 בטבלת הנוכחות של ההנהלה, מסומנים כמשוערים (משה אישר).
-- member_days התחילה לספור רק ב-25.11, ו-reads שומרת לכל דיון רק את הפתיחה האחרונה, ולכן חסרו קריאות של הימים האלה.
-- השורות נבנו מאיחוד public.reads בכל הגיבויים (20.11 עד 13.12) ובמסד החי, בלי כפילויות של חבר, דיון וזמן, ובלי חשבון הבדיקה.
-- n = מספר הפתיחות בלבד; הודעות וסימונים נספרים בפונקציה בנפרד, כמו קודם.
-- חשוב: admin_member_activity לוקחת את תחילת member_days כ-min(day), ולכן כל הימים 15.11 עד 24.11 נכנסים יחד, וכל יום כולל גם את מה ש-reads נותן היום.
-- estimated: יום ששוחזר ולא נספר בזמן אמת. הפונקציה מחזירה לכל חבר גם est, רשימת הימים המשוערים שלו.
-- privacy-test: privacy-leaks.js, adminActivity (פעילות במקום סגור למנהל לא נספרת; ביקורת: במקום פתוח כן).
-- member_days סופרת רק מספר פתיחות ליום, בלי מקום, ולכן היא נשארת כמו שהיא.
-- שורה של חבר שאינו קיים במסד (אתר הניסיון) מדולגת. בטוח להריץ שוב. ביטול: update-262-revert.sql.
alter table public.member_days add column if not exists estimated boolean not null default false;

insert into public.member_days (member_id, day, n, estimated)
select v.m, v.d, v.n, true from (values
('162a8d58-2614-47a8-a261-f93652c0f8a5'::uuid, '2026-11-15'::date, 7),
('1a2c3ec9-efb0-421e-ab85-4b31c2850dc9'::uuid, '2026-11-15'::date, 3),
('32b23738-1697-49d2-a093-2216a85aa860'::uuid, '2026-11-15'::date, 1),
('49fb1607-63d5-4877-83e1-901f4de98758'::uuid, '2026-11-15'::date, 3),
('4fbfe929-05bd-41e3-93c8-71412f2f8a4e'::uuid, '2026-11-15'::date, 2),
('e8ea39e5-23a9-4f01-b5ea-3b648d5d7f97'::uuid, '2026-11-15'::date, 1),
('162a8d58-2614-47a8-a261-f93652c0f8a5'::uuid, '2026-11-16'::date, 9),
('32b23738-1697-49d2-a093-2216a85aa860'::uuid, '2026-11-16'::date, 8),
('49fb1607-63d5-4877-83e1-901f4de98758'::uuid, '2026-11-16'::date, 7),
('4fbfe929-05bd-41e3-93c8-71412f2f8a4e'::uuid, '2026-11-16'::date, 1),
('8b40419c-d93e-4777-9404-efdf3fc672d1'::uuid, '2026-11-16'::date, 4),
('162a8d58-2614-47a8-a261-f93652c0f8a5'::uuid, '2026-11-17'::date, 2),
('32b23738-1697-49d2-a093-2216a85aa860'::uuid, '2026-11-17'::date, 2),
('4fbfe929-05bd-41e3-93c8-71412f2f8a4e'::uuid, '2026-11-17'::date, 6),
('e8ea39e5-23a9-4f01-b5ea-3b648d5d7f97'::uuid, '2026-11-17'::date, 2),
('162a8d58-2614-47a8-a261-f93652c0f8a5'::uuid, '2026-11-18'::date, 6),
('1a2c3ec9-efb0-421e-ab85-4b31c2850dc9'::uuid, '2026-11-18'::date, 2),
('32b23738-1697-49d2-a093-2216a85aa860'::uuid, '2026-11-18'::date, 1),
('4fbfe929-05bd-41e3-93c8-71412f2f8a4e'::uuid, '2026-11-18'::date, 3),
('162a8d58-2614-47a8-a261-f93652c0f8a5'::uuid, '2026-11-19'::date, 8),
('32b23738-1697-49d2-a093-2216a85aa860'::uuid, '2026-11-19'::date, 3),
('49fb1607-63d5-4877-83e1-901f4de98758'::uuid, '2026-11-19'::date, 15),
('4fbfe929-05bd-41e3-93c8-71412f2f8a4e'::uuid, '2026-11-19'::date, 12),
('60ed8a8c-9d37-4163-b646-b041cccdc352'::uuid, '2026-11-19'::date, 23),
('7a6baea4-085f-48e0-82e8-dd84827dd072'::uuid, '2026-11-19'::date, 10),
('162a8d58-2614-47a8-a261-f93652c0f8a5'::uuid, '2026-11-20'::date, 3),
('32b23738-1697-49d2-a093-2216a85aa860'::uuid, '2026-11-20'::date, 7),
('3bea3372-9325-4673-96af-8d74486d522c'::uuid, '2026-11-20'::date, 2),
('49fb1607-63d5-4877-83e1-901f4de98758'::uuid, '2026-11-20'::date, 2),
('4fbfe929-05bd-41e3-93c8-71412f2f8a4e'::uuid, '2026-11-20'::date, 2),
('60ed8a8c-9d37-4163-b646-b041cccdc352'::uuid, '2026-11-20'::date, 3),
('7a6baea4-085f-48e0-82e8-dd84827dd072'::uuid, '2026-11-20'::date, 2),
('e8ea39e5-23a9-4f01-b5ea-3b648d5d7f97'::uuid, '2026-11-20'::date, 7),
('162a8d58-2614-47a8-a261-f93652c0f8a5'::uuid, '2026-11-21'::date, 6),
('32b23738-1697-49d2-a093-2216a85aa860'::uuid, '2026-11-21'::date, 7),
('36cf750b-dee6-4c55-a5fd-01eee80904d8'::uuid, '2026-11-21'::date, 12),
('3bea3372-9325-4673-96af-8d74486d522c'::uuid, '2026-11-21'::date, 4),
('4fbfe929-05bd-41e3-93c8-71412f2f8a4e'::uuid, '2026-11-21'::date, 11),
('53c94801-c84c-408b-b6bf-e2a610ccb1c3'::uuid, '2026-11-21'::date, 18),
('60ed8a8c-9d37-4163-b646-b041cccdc352'::uuid, '2026-11-21'::date, 11),
('162a8d58-2614-47a8-a261-f93652c0f8a5'::uuid, '2026-11-22'::date, 12),
('32b23738-1697-49d2-a093-2216a85aa860'::uuid, '2026-11-22'::date, 4),
('4fbfe929-05bd-41e3-93c8-71412f2f8a4e'::uuid, '2026-11-22'::date, 13),
('60ed8a8c-9d37-4163-b646-b041cccdc352'::uuid, '2026-11-22'::date, 7),
('162a8d58-2614-47a8-a261-f93652c0f8a5'::uuid, '2026-11-23'::date, 9),
('1a2c3ec9-efb0-421e-ab85-4b31c2850dc9'::uuid, '2026-11-23'::date, 1),
('32b23738-1697-49d2-a093-2216a85aa860'::uuid, '2026-11-23'::date, 6),
('3bea3372-9325-4673-96af-8d74486d522c'::uuid, '2026-11-23'::date, 2),
('4fbfe929-05bd-41e3-93c8-71412f2f8a4e'::uuid, '2026-11-23'::date, 8),
('60ed8a8c-9d37-4163-b646-b041cccdc352'::uuid, '2026-11-23'::date, 8),
('7a6baea4-085f-48e0-82e8-dd84827dd072'::uuid, '2026-11-23'::date, 11),
('b4913f8f-1ce3-44a0-aeab-622e9fc9420b'::uuid, '2026-11-23'::date, 2),
('162a8d58-2614-47a8-a261-f93652c0f8a5'::uuid, '2026-11-24'::date, 28),
('32b23738-1697-49d2-a093-2216a85aa860'::uuid, '2026-11-24'::date, 4),
('49fb1607-63d5-4877-83e1-901f4de98758'::uuid, '2026-11-24'::date, 9),
('4fbfe929-05bd-41e3-93c8-71412f2f8a4e'::uuid, '2026-11-24'::date, 5),
('60ed8a8c-9d37-4163-b646-b041cccdc352'::uuid, '2026-11-24'::date, 7),
('7a6baea4-085f-48e0-82e8-dd84827dd072'::uuid, '2026-11-24'::date, 11),
('8b40419c-d93e-4777-9404-efdf3fc672d1'::uuid, '2026-11-24'::date, 1)
) v(m, d, n) join public.profiles p on p.id = v.m
on conflict (member_id, day) do nothing;

create or replace function public.admin_member_activity(p_days int default 30) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d int := greatest(7, least(coalesce(p_days, 30), 90)); since date; out jsonb; me uuid := auth.uid();
begin
  if not exists (select 1 from profiles where id = me and is_admin and removed_at is null) then
    raise exception 'הנהלת בית המדרש בלבד' using errcode = '42501';
  end if;
  since := coalesce((select min(day) from member_days), 'infinity'::date);
  -- המחיצה (ביצועים, 15.12.2026): רק פעילות במקומות שהמנהל שקורא רואה בעצמו, לפי member_sees_space ו-thread_open_to.
  -- פורום סגור, צ'אט של אחרים, דיון לנשואים ותגית סגורה שהוא לא בהם לא נספרים, ולא מזיזים את ״נראה לאחרונה״.
  with vs as (select sp.id from spaces sp where public.member_sees_space(me, sp.id)),
  vt as (select th.id from threads th join vs on vs.id = th.space_id where public.thread_open_to(th.id, me)),
  vp as (select p.id, p.author, p.created_at, p.deleted from posts p join vs on vs.id = p.space_id
          where p.thread_id is null or p.thread_id in (select id from vt)),
  vr as (select r.member_id, r.read_at from reads r
          where (case when r.key ~ '^t:[0-9a-f-]{36}$' then substr(r.key, 3)::uuid end) in (select id from vt)
             or (case when r.key ~ '^s:[0-9a-f-]{36}$' then substr(r.key, 3)::uuid end) in (select id from vs)),
  vx as (select x.member_id, x.created_at from reactions x join vp on vp.id = x.post_id),
  act as (
    select member_id m, (read_at at time zone 'Asia/Jerusalem')::date dd, 1 n, read_at t from vr
     where read_at > now() - make_interval(days => d + 1) and (read_at at time zone 'Asia/Jerusalem')::date < since
    union all select member_id, day, n, (day + time '12:00') at time zone 'Asia/Jerusalem' from member_days where day >= (now() at time zone 'Asia/Jerusalem')::date - d
    union all select author, (created_at at time zone 'Asia/Jerusalem')::date, 1, created_at from vp where author is not null and created_at > now() - make_interval(days => d + 1)
    union all select member_id, (created_at at time zone 'Asia/Jerusalem')::date, 1, created_at from vx where created_at > now() - make_interval(days => d + 1)),
  byday as (select m, dd, sum(n)::int n from act group by 1, 2),
  lastseen as (
    select m, max(t) t from (
      select member_id m, read_at t from vr union all select author, created_at from vp where author is not null
      union all select member_id, created_at from vx) x group by m),
  mem as (
    select p.id, p.name, p.joined_at from profiles p
     where p.removed_at is null and p.id <> '50d832e4-4cbe-47dd-9482-544e40d8c7e4'
       and coalesce(p.email, '') not like '%.invalid' and coalesce(p.email, '') not like '%@ladaat-demo.example')
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', mem.id, 'name', mem.name, 'joined', mem.joined_at,
           'last', (select t from lastseen where lastseen.m = mem.id),
           'days', coalesce((select jsonb_object_agg(dd, n) from byday where byday.m = mem.id), '{}'::jsonb),
           'est', coalesce((select jsonb_agg(md.day order by md.day) from member_days md where md.member_id = mem.id and md.estimated and md.day >= (now() at time zone 'Asia/Jerusalem')::date - d), '[]'::jsonb),
           'posts', (select count(*) from vp where vp.author = mem.id and not coalesce(vp.deleted, false)))
         order by (select t from lastseen where lastseen.m = mem.id) desc nulls last), '[]'::jsonb)
    into out from mem;
  return out;
end $$;
revoke all on function public.admin_member_activity(int) from public, anon;
grant execute on function public.admin_member_activity(int) to authenticated;
select 'עדכון 262 הותקן: ימי הנוכחות 15.11 עד 24.11 שוחזרו ומסומנים כמשוערים' as status;
