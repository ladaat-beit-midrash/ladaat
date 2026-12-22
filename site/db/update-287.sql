-- לדעת · update 287: שבוע ראשון מסודר לחבר חדש (משה, 20.12.2026: ״שבוע ראשון מסודר לחבר חדש״, אושר בהחלטות היום)
-- privacy-review: נסקר ב-20.12.2026 (משרד/מנהל/מסירות-עובדים-15-12/אבטחה-287-288.md, אושר לעלות אחרי התיקונים). משה אישר לחי ב-22.12. בדיקה עצמית 20.12.2026: טבלה אחת חדשה (first_week_sent) סגורה לכל חבר (RLS בלי כללים, בלי הרשאות), כל הפונקציות לשרת בלבד;
--   הדיון שנבחר הוא מפורום פתוח בלבד (לא נשואים, לא תגית סגורה, לא חוג, לא מקום פרטי), ושום תוכן הודעה לא נכנס למייל או להתראה, רק כותרת הדיון.
-- privacy-test: site/tools/staging/first-week-test.js (באתר הניסיון, בעסקה שבוטלה: בחירת הדיון ושלושת סוגי הדיונים שלא נבחרים, מי מקבל ומי לא, חלונות הזמן, שבת, ושחבר לא קורא את הטבלה).
-- privacy: ההתראה (בפעמון) נושאת רק את כותרת הדיון ואת מזהה המקום והדיון, והדיון נבחר מפורום פתוח בלבד (is_public, לא married_only, בלי חוג, בלי תגית סגורה ובלי תגית נשואים), ולכן אין צורך ב-member_sees_space וב-thread_open_to; הפעמון בעצמו מסנן לפי canSee.
-- married-trace: אין. הטבלה לא נוגעת בתוכן, והדיון הנבחר לא יכול להיות של נשואים (tags_married, married_only).
--
-- מה כבר היה (ולכן לא נבנה כאן): ״ברוך הבא״ לכל החברים (update-131), שורות ברכה מוותיקים (228), ברכה מעוזר AI בצ'אט אחרי 3 עד 30 יום (157).
-- מה שחסר, והעדכון הזה משלים: רצף עדין בשם משה, שלושה צעדים לכל היותר, בלי להציף:
--   יום 1 (20 שעות עד 5 ימים מההצטרפות): מייל קצר בשם משה, עם דיון פעיל אחד מבית המדרש הפתוח שנבחר אוטומטית. מי שאין לו כתובת שאפשר לשלוח אליה,
--          או שבחר ״לא לשלוח״ במיילים, מקבל שורה בפעמון במקום המייל.
--   יום 3 (3 עד 6 ימים): שורה אחת בפעמון, רק למי שעוד לא כתב, ורק אם ברכת עוזר AI (157) לא כיסתה את היום הזה: אם היא נכתבה, או שהיא עומדת להיכתב
--          (חבר שנכנס ועוזר AI דולק), לא מוסיפים עוד נגיעה באותו יום.
--   יום 7 (7 עד 10 ימים): אולי שורה אחת בפעמון, רק למי שעוד לא כתב ועדיין נכנס בשלושת הימים האחרונים (מי שלא נכנס יקבל את הצעת הגשר של update-288).
--          כבוי בהגדרה first_week.d7 = false.
-- בשבת ובחג לא נשלח דבר (is_quiet), ורק בין 09:00 ל-18:59 שעון ישראל. ההצטרפות מעדכון זה והלאה בלבד: first_week.since נקבע בהתקנה, ואין נגיעה בחברים שכבר היו.
-- מייל יוצא דרך notice_call (אותה מכסה יומית של 95, אותו קישור אישי לכניסה), ולא יוצא אם נשארו פחות מ-10 מיילים להיום.
-- בטוח להריץ שוב. ביטול: update-287-revert.sql

-- 1. what was sent to whom: one row per member and step, so no step is ever sent twice
create table if not exists public.first_week_sent (
  member_id  uuid not null references public.profiles(id) on delete cascade,
  step       text not null check (step in ('d1', 'd3', 'd7')),
  how        text not null check (how in ('mail', 'bell')),
  thread_id  uuid,
  at         timestamptz not null default now(),
  primary key (member_id, step)
);
alter table public.first_week_sent enable row level security;      -- no policy: only the server reads and writes it
revoke all on public.first_week_sent from anon, authenticated;
grant select, insert on public.first_week_sent to service_role;
drop trigger if exists a_guard_read_only on public.first_week_sent;
create trigger a_guard_read_only before insert or update or delete on public.first_week_sent for each statement execute function public.guard_read_only();   -- as every table since update-275

-- 2. the setting. Without a row nothing runs; the first install writes the day it was installed, so no member who is already here is touched
insert into public.settings (key, value) values ('first_week', jsonb_build_object('on', true, 'd7', true, 'since', now()))
  on conflict (key) do nothing;

-- 3. one open discussion that is alive now: the open forums only (never married-only, a closed tag, a circle or a private place), a discussion of the kind
--    "thread" that at least two different members wrote in during the last 14 days, in at least 3 messages, that the new member did not open and has not written in.
--    The most voices first, then the most recent. avoid_ = the discussion of the last step, so a second step brings another one when there is one
create or replace function public.first_week_pick(m uuid, avoid_ uuid default null)
returns table (thread_id uuid, space_id uuid, title text, voices int, msgs int)
language sql stable security definer set search_path = public as $$
  select th.id, th.space_id, btrim(regexp_replace(th.title, '[.:;,[:space:]]+$', '')), count(distinct po.author)::int, count(po.id)::int
  from threads th
  join spaces sp on sp.id = th.space_id
  join posts po on po.thread_id = th.id
  where th.deleted_at is null and th.kind = 'thread' and nullif(btrim(th.title), '') is not null
    and sp.kind = 'forum' and sp.is_public and not sp.fixed and not sp.married_only and sp.circle is null and sp.deleted_at is null
    and not public.tags_married(th.tags)
    -- the title goes into a mail in Moshe's name: a member's title that holds an address or a link is never put there (a link in a title would be made a clickable link in the mail)
    and char_length(th.title) <= 200 and th.title !~* '(://|www\.|@)'
    and not exists (select 1 from categories c where c.restricted and c.name = any(th.tags))
    and po.created_at >= now() - interval '14 days' and not po.deleted and po.hidden_at is null and not po.by_ai and po.author is not null
    and th.author is distinct from m
    and not exists (select 1 from posts mine where mine.thread_id = th.id and mine.author = m)
    and th.id is distinct from avoid_
  group by th.id, th.space_id, th.title
  having count(distinct po.author) >= 2 and count(po.id) >= 3
  order by count(distinct po.author) desc, max(po.created_at) desc
  limit 1;
$$;
revoke all on function public.first_week_pick(uuid, uuid) from public, anon, authenticated;
grant execute on function public.first_week_pick(uuid, uuid) to service_role;

-- 4. the words (the spirit: משרד/רוח; a single member, masculine, no exclamation marks, nothing to prove). subject is for the mail only
create or replace function public.first_week_text(step_ text, who text, title_ text, link_ text, how_ text)
returns jsonb language sql immutable set search_path = public as $$
  select case
    when step_ = 'd1' and how_ = 'mail' and title_ is not null then jsonb_build_object(
      'subject', 'ברוך הבא לבית המדרש',
      'text', 'שלום ' || who || ',' || E'\n\n' ||
        'שמחתי שהצטרפת לבית המדרש.' || E'\n\n' ||
        'אין כאן שום חובה. אבל אם בא לך להתחיל ממקום כלשהו, בימים האלה מתנהל דיון שאולי יעניין אותך:' || E'\n\n' ||
        title_ || E'\n' || link_ || E'\n\n' ||
        'מספיקה שורה אחת, גם שאלה או ספק. כאן ״איני יודע״ הוא התחלה טובה.' || E'\n\n' ||
        'בברכה,' || E'\n' || 'משה')
    when step_ = 'd1' and how_ = 'mail' then jsonb_build_object(
      'subject', 'ברוך הבא לבית המדרש',
      'text', 'שלום ' || who || ',' || E'\n\n' ||
        'שמחתי שהצטרפת לבית המדרש.' || E'\n\n' ||
        'אין כאן שום חובה. אפשר להסתובב קצת, לקרוא, ובבוא העת לכתוב שורה אחת, גם שאלה או ספק. כאן ״איני יודע״ הוא התחלה טובה.' || E'\n\n' ||
        link_ || E'\n\n' ||
        'בברכה,' || E'\n' || 'משה')
    when step_ = 'd1' then jsonb_build_object(
      'text', 'ברוך הבא לבית המדרש. אם בא לך להתחיל, מתנהל עכשיו הדיון ״' || title_ || '״. מספיקה שורה אחת, גם שאלה או ספק.')
    when step_ = 'd3' then jsonb_build_object(
      'text', 'הדיון ״' || title_ || '״ עדיין פתוח, אם בא לך להצטרף. מספיקה שורה אחת, גם שאלה.')
    when step_ = 'd7' then jsonb_build_object(
      'text', 'עבר שבוע מאז שהצטרפת, וגם מי שקורא בלבד הוא חלק מבית המדרש. אם עולה לך שאלה, אפשר להתחיל ב״' || title_ || '״.')
  end;
$$;
revoke all on function public.first_week_text(text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.first_week_text(text, text, text, text, text) to service_role;

-- 5. the run. dry = true writes and sends nothing and only says what would go. anytime = true skips the hour and the Shabbat check (for tests). p_only = one member
create or replace function public.first_week_run(dry boolean default false, anytime boolean default false, p_only uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  cfg jsonb := coalesce((select value from settings where key = 'first_week'), '{}');
  since timestamptz := case when cfg ? 'since' then (cfg->>'since')::timestamptz else 'infinity' end;
  link text := coalesce(cfg->>'link', 'https://divine-sunset-7d29.ml364412435.workers.dev/');
  today date := (now() at time zone 'Asia/Jerusalem')::date;
  hr int := extract(hour from (now() at time zone 'Asia/Jerusalem'))::int;
  room int; m record; step text; how text; pk record; tx jsonb; ai_on boolean; ai_covers boolean; out jsonb := '[]'::jsonb; sent int := 0; mails int := 0;
begin
  if coalesce((cfg->>'on')::boolean, false) is not true then return jsonb_build_object('on', false, 'sent', 0); end if;
  -- one run at a time: a second run (by hand, while the hourly one is going) would not see what the first sent and could send the same mail twice
  if not dry and not pg_try_advisory_xact_lock(hashtext('ladaat-first-week')) then return jsonb_build_object('busy', true, 'sent', 0); end if;
  if not anytime and (public.is_quiet() or hr < 9 or hr > 18) then return jsonb_build_object('quiet', true, 'sent', 0); end if;
  room := 95 - coalesce((select c.n from mail_count c where c.day = today), 0);
  ai_on := coalesce((select value->>'enabled' from settings where key = 'ai'), 'true') <> 'false'
       and coalesce((select value->'features'->'welcome'->>'on' from settings where key = 'ai'), 'true') <> 'false';
  for m in
    select p.id, p.name, p.email, p.prefs, p.joined_at,
      extract(epoch from (now() - p.joined_at)) / 86400.0 as age_d,
      (select count(*) from posts x where x.author = p.id and not x.deleted and not x.by_ai) as wrote,
      public.member_last_seen(p.id) as seen_at,
      exists (select 1 from auth.users u where u.id = p.id and u.banned_until > now()) as banned,
      exists (select 1 from auth.users u where u.id = p.id and u.last_sign_in_at is not null) as signed_in
    from profiles p
    where p.joined_at >= since and p.joined_at >= now() - interval '10 days' and p.joined_at <= now() - interval '20 hours'
      and p.removed_at is null and not p.is_admin and not coalesce(p.no_rank, false) and not coalesce(p.read_only, false)
      and p.id <> '50d832e4-4cbe-47dd-9482-544e40d8c7e4'::uuid and p.name is distinct from 'לדעת את השם'
      and (p_only is null or p.id = p_only)
    order by p.joined_at
    limit 10
  loop
    continue when m.banned;
    step := null;
    if m.age_d >= 20.0 / 24 and m.age_d < 5 and not exists (select 1 from first_week_sent s where s.member_id = m.id and s.step = 'd1') then
      step := 'd1';
    elsif m.age_d >= 3 and m.age_d < 6 and m.wrote = 0 and not exists (select 1 from first_week_sent s where s.member_id = m.id and s.step = 'd3') then
      -- the AI's welcome (update-157) is the day-3 touch when it came or is about to come: not a second one on the same day
      ai_covers := exists (select 1 from ai_welcome w where w.member_id = m.id and w.at > now() - interval '3 days')
        or (ai_on and m.signed_in and not exists (select 1 from ai_welcome w where w.member_id = m.id));
      if not ai_covers then step := 'd3'; end if;
    elsif m.age_d >= 7 and m.age_d < 10 and m.wrote = 0 and coalesce((cfg->>'d7')::boolean, true)
      and m.seen_at >= now() - interval '3 days' and not exists (select 1 from first_week_sent s where s.member_id = m.id and s.step = 'd7') then
      step := 'd7';
    end if;
    continue when step is null;

    -- the discussion: the open one that is most alive now (the same for a member's later steps while it still is, as nothing here remembers a pick)
    select * into pk from public.first_week_pick(m.id, null);
    -- how: a mail only on day 1, to a member with an address that can be written to, who did not choose "לא לשלוח"; otherwise the bell
    how := case when step = 'd1' and coalesce(m.prefs->>'freq', 'day') <> 'off'
                 and m.email ~ '^[^[:space:]@<>]{1,64}@[^[:space:]@<>]{1,190}\.[^[:space:]@<>]{2,24}$' and m.email not like '%.invalid' then 'mail' else 'bell' end;
    if step <> 'd1' and pk.thread_id is null then continue; end if;      -- the later steps are a nudge to a discussion; without one there is nothing to say
    if how = 'bell' and pk.thread_id is null then continue; end if;       -- a bell line with no place to open is not shown by the site
    if how = 'mail' and room - mails < 10 then continue; end if;          -- the day's mail is nearly spent: tomorrow

    tx := public.first_week_text(step, split_part(coalesce(m.name, ''), ' ', 1), pk.title,
            case when pk.thread_id is null then link else link || '#t-' || pk.thread_id end, how);
    out := out || jsonb_build_array(jsonb_build_object('member', m.id, 'step', step, 'how', how, 'thread', pk.thread_id, 'subject', tx->>'subject', 'text', tx->>'text'));
    if dry then continue; end if;

    if how = 'mail' then
      perform public.notice_call(jsonb_build_object('subject', tx->>'subject', 'text', tx->>'text', 'members', jsonb_build_array(m.id), 'send', true));
      mails := mails + 1;
    else
      insert into notifications (to_member, kind, text, target) values (m.id, 'welcomeweek', tx->>'text', jsonb_build_object('s', pk.space_id, 't', pk.thread_id));
    end if;
    insert into first_week_sent (member_id, step, how, thread_id) values (m.id, step, how, pk.thread_id) on conflict do nothing;
    insert into admin_log (by_member, text) values (null, 'שבוע ראשון, ' || case step when 'd1' then 'יום 1' when 'd3' then 'יום 3' else 'יום 7' end || ' (' || case how when 'mail' then 'מייל' else 'פעמון' end || '): ' || coalesce(m.name, 'חבר'));
    sent := sent + 1;
  end loop;
  return jsonb_build_object('dry', dry, 'sent', case when dry then 0 else sent end, 'would', case when dry then jsonb_array_length(out) else null end, 'items', out);
end $$;
revoke all on function public.first_week_run(boolean, boolean, uuid) from public, anon, authenticated;
grant execute on function public.first_week_run(boolean, boolean, uuid) to service_role;

-- 6. the schedule: once an hour between 09:00 and 18:59 Israel time (the function itself checks the hour and Shabbat and Yom Tov, so the summer clock is fine too).
--    A failure is swallowed: nothing here may stop anything else
create or replace function public.first_week_call() returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.first_week_run(false, false, null);
exception when others then
  insert into admin_log (by_member, text) values (null, 'שבוע ראשון: הריצה נכשלה (' || left(sqlerrm, 120) || ')');
end $$;
revoke all on function public.first_week_call() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'ladaat-first-week';
    perform cron.schedule('ladaat-first-week', '10 6-17 * * *', $c$select public.first_week_call()$c$);
  end if;
end $$;

select 'עדכון 287 הותקן' as status;
