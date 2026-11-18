-- update-190: לוח הזמנים של המיילים לחברים (משה, 18.11; משרד\סיכומים\לוח-זמנים.md)
-- 1. הסיכום היומי: כל ערב ב-23:00 שעון ישראל, ראשון עד חמישי ובמוצאי שבת. ביום שישי אין יומי: מה שהצטבר מחמישי בלילה
--    יוצא במוצאי שבת ב-23:00 (שבת תמיד יוצאת לפני 23:00 בירושלים). ערב חג וחג: mail_call כבר בודק is_quiet ולא שולח,
--    והריצה הראשונה אחרי צאת החג אוספת הכול.
-- 2. הסיכום השבועי: יום שישי ב-13:00 שעון ישראל (במקום חמישי 18:30). אם יום שישי היה חג ולא נשלח כלום, ראשון ב-13:00
--    משלים (רק כשאף חבר לא קיבל שבועי ב-4 הימים האחרונים).
-- 3. הפסקאות האישיות של השבועי (update-77/89) נכתבות מרביעי 10:00 (אחרי שמכסת Gemini מתחדשת) עד שישי 12:00,
--    ו-period שלהן הוא יום שישי, התאריך שהמייל קורא (mail/index.ts: היום בישראל).
-- שעון קיץ: pg_cron רץ ב-UTC. כל משימה רצה בשתי השעות האפשריות ב-UTC, ו-israel_hour() מעביר רק את זו שהיא השעה הנכונה בישראל.
-- לביטול: update-190-revert.sql.

create or replace function public.israel_hour(at timestamptz default now()) returns int
language sql stable set search_path = public as $$
  select extract(hour from at at time zone 'Asia/Jerusalem')::int;
$$;
revoke all on function public.israel_hour(timestamptz) from public, anon, authenticated;

create or replace function public.weekly_personal_window(at timestamptz default now(), out period date, out w_from timestamptz, out w_to timestamptz)
language sql stable set search_path = public as $$
  with d as (select (at at time zone 'Asia/Jerusalem')::date as today)
  select fri, ((fri - 2)::timestamp + time '10:00') at time zone 'Asia/Jerusalem', (fri::timestamp + time '12:00') at time zone 'Asia/Jerusalem'
  from (select today + ((5 - extract(dow from today)::int + 7) % 7) as fri from d) x;
$$;

-- פסקאות שכבר נכתבו השבוע לחמישי עוברות לשישי, כדי שלא ייכתבו שוב
update public.weekly_personal wp set period = wp.period + 1
where extract(dow from wp.period) = 4 and wp.period >= (now() at time zone 'Asia/Jerusalem')::date
  and not exists (select 1 from public.weekly_personal x where x.member_id = wp.member_id and x.period = wp.period + 1);

do $$
declare j text;
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    foreach j in array array['ladaat-mail-day', 'ladaat-mail-day-fri', 'ladaat-mail-day-sat', 'ladaat-mail-week'] loop
      if exists (select 1 from cron.job where jobname = j) then perform cron.unschedule(j); end if;
    end loop;
    perform cron.schedule('ladaat-mail-day', '0 20,21 * * 0-4,6', $c$select public.mail_call('day') where public.israel_hour() = 23$c$);
    perform cron.schedule('ladaat-mail-week', '0 10,11 * * 5', $c$select public.mail_call('week') where public.israel_hour() = 13$c$);
    perform cron.schedule('ladaat-mail-week-late', '0 10,11 * * 0', $c$select public.mail_call('week') where public.israel_hour() = 13
      and not exists (select 1 from public.mail_state where last_weekly_at > now() - interval '4 days')$c$);
    perform cron.schedule('ladaat-week-prep', '*/2 7-21 * * 3,4,5', $c$select public.mail_call('weekprep') where public.weekly_personal_pending()$c$);
    -- ההזמנות לא באותה דקה כמו mail-sweep (שתיהן קוראות לפונקציית המייל)
    perform cron.alter_job(jobid, schedule := '5-55/10 * * * *') from cron.job where jobname = 'ladaat-mail-invites';
  end if;
end $$;

select 'עדכון 190 הותקן' as status;
