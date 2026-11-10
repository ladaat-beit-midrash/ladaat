-- לדעת · update 77: פסקה אישית בראש המייל השבועי, במודל החינמי, מפוזרת על פני יומיים (בקשת משה, 11.2026)
-- המייל השבועי יוצא ביום חמישי ב-16:30 (UTC). לפניו, בין רביעי 07:00 לחמישי 16:00 שעון ישראל, כל חבר מקבל משבצת זמן קבועה משלו
-- (גיבוב של המזהה שלו). מתזמן כל 2 דקות קורא לפונקציית המייל במצב "weekprep", והיא מבקשת מפונקציית ה-AI עד 3 פסקאות בכל ריצה,
-- כלומר לכל היותר 1.5 בדקה. פונקציית ה-AI עוצרת כשהשימוש החינמי של היום מגיע לשורת הרזרבה, כדי להשאיר מקום למשימות האוטומטיות האחרות.
-- פרטיות: התוכן הוא רק מה שאפשר לשלוח לבינה בלי הסכמה של החבר. מספרים בלבד (כמה תגובות, תיוגים, סימונים והודעות שכתב), וכותרות של דיונים
-- בפורומים הציבוריים בלבד, באותו מסנן של digest_source (בלי צ'אטים, קבוצות, מקומות לנשואים, תגיות סגורות, הודעות שנמחקו או הוסתרו).
-- תוכן ממקומות פרטיים לא נשלח לבינה בלי הסכמת החבר, ולכן הוא לא נכלל כאן.
--   • weekly_personal: הפסקה של כל חבר לשבוע (period = יום חמישי של אותו שבוע, בתאריך ישראל). נקרא ונכתב רק בשרת.
--   • weekly_personal_rows(n, at): עד n חברים שהמשבצת שלהם הגיעה ועוד אין להם פסקה, עם הנתונים שלהם. לשרת בלבד.
--   • weekly_personal_due(key, n): אותו דבר, עם מפתח המייל (mail_hook_key), לפונקציית המייל.
--   • weekly_personal_pending(): האם יש מישהו שהגיע זמנו, כדי שהמתזמן לא יקרא לפונקציה סתם.
-- אפשר להריץ פעמיים. ביטול: update-77-revert.sql

create table if not exists public.weekly_personal (
  member_id  uuid not null references public.profiles(id) on delete cascade,
  period     date not null,
  text       text not null,
  made_at    timestamptz not null default now(),
  primary key (member_id, period)
);
alter table public.weekly_personal enable row level security;
revoke all on public.weekly_personal from anon, authenticated;

-- this week's Thursday (the day of the weekly mail), and the window before it, in Israel time
create or replace function public.weekly_personal_window(at timestamptz default now(), out period date, out w_from timestamptz, out w_to timestamptz)
language sql stable set search_path = public as $$
  with d as (select (at at time zone 'Asia/Jerusalem')::date as today)
  select thu, ((thu - 1)::timestamp + time '07:00') at time zone 'Asia/Jerusalem', (thu::timestamp + time '16:00') at time zone 'Asia/Jerusalem'
  from (select today + ((4 - extract(dow from today)::int + 7) % 7) as thu from d) x;
$$;

create or replace function public.weekly_personal_rows(n int, at timestamptz default now())
returns table (member_id uuid, period date, name text, title text, counts jsonb, wrote int, mine jsonb, hot jsonb)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare w record;
begin
  select * into w from public.weekly_personal_window(at);
  if at < w.w_from or at >= w.w_to then return; end if;
  return query
  with pub as (   -- the public discussion of the week: the same rules as digest_source (update-65)
    select po.author, th.id as tid, th.title
    from posts po join threads th on th.id = po.thread_id join spaces sp on sp.id = po.space_id
    where po.created_at >= at - interval '7 days' and po.created_at < at
      and sp.kind = 'forum' and sp.is_public and not sp.fixed and not sp.married_only and sp.circle is null and sp.deleted_at is null
      and th.deleted_at is null and not po.deleted and po.hidden_at is null
      and not public.tags_married(th.tags)
      and not exists (select 1 from categories c where c.restricted and c.name = any(th.tags))
  ), hot as (
    select coalesce(jsonb_agg(jsonb_build_object('title', x.title, 'n', x.n) order by x.n desc), '[]'::jsonb) as list
    from (select pub.title, count(*) as n from pub group by pub.tid, pub.title order by count(*) desc limit 4) x
  ), who as (
    select p.id, p.name, p.title,
      w.w_from + make_interval(mins => (abs(hashtext(p.id::text)) % greatest(1, (extract(epoch from (w.w_to - w.w_from)) / 60)::int - 30))) as slot
    from profiles p join mail_state ms on ms.member_id = p.id
    where p.email not like '%.invalid'
      and coalesce((p.prefs->>'weekly')::boolean, true)
      and not exists (select 1 from auth.users u where u.id = p.id and u.banned_until > now())
      and not exists (select 1 from weekly_personal wp where wp.member_id = p.id and wp.period = w.period)
  )
  select who.id, w.period, who.name, who.title,
    (select coalesce(jsonb_object_agg(k.kind, k.c), '{}'::jsonb) from (
       select n.kind, count(*) as c from notifications n
        where n.to_member = who.id and n.created_at >= at - interval '7 days' and n.created_at < at group by n.kind) k),
    (select count(*)::int from posts po where po.author = who.id and not po.deleted and po.created_at >= at - interval '7 days' and po.created_at < at),
    (select coalesce(jsonb_agg(distinct pub.title), '[]'::jsonb) from pub where pub.author = who.id),
    (select hot.list from hot)
  from who
  where who.slot <= at
  order by who.slot
  limit greatest(0, least(n, 10));
end $$;
revoke all on function public.weekly_personal_rows(int, timestamptz) from public, anon, authenticated;
grant execute on function public.weekly_personal_rows(int, timestamptz) to service_role;

create or replace function public.weekly_personal_due(key text, n int)
returns table (member_id uuid, period date, name text, title text, counts jsonb, wrote int, mine jsonb, hot jsonb)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
begin
  -- "is distinct from": with no stored key at all, every key is refused
  if key is null or key is distinct from (select decrypted_secret from vault.decrypted_secrets where name = 'mail_hook_key') then raise exception 'bad key'; end if;
  delete from weekly_personal where period < current_date - 30;   -- old weeks are not kept
  return query select * from public.weekly_personal_rows(n, now());
end $$;
revoke all on function public.weekly_personal_due(text, int) from public, anon, authenticated;
grant execute on function public.weekly_personal_due(text, int) to service_role;

create or replace function public.weekly_personal_pending() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.weekly_personal_rows(1, now()));
$$;
revoke all on function public.weekly_personal_pending() from public, anon, authenticated;

-- Wednesday and Thursday (UTC days), every 2 minutes, only while someone is due (mail_call itself is silent on Shabbat and holidays)
select cron.schedule('ladaat-week-prep', '*/2 * * * 3,4', $$select public.mail_call('weekprep') where public.weekly_personal_pending()$$);

select 'עדכון 77 הותקן' as status;
