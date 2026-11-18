-- ביטול update-190: חזרה לזמנים של update-10/89/23 (יומי 18:00 א-ה, שישי 10:00, מוצ"ש 21:00; שבועי חמישי 18:30)
-- הפסקאות האישיות שהועברו לשישי נשארות (נמחקות לבד אחרי 30 יום).
do $$
declare j text;
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    foreach j in array array['ladaat-mail-day', 'ladaat-mail-week', 'ladaat-mail-week-late'] loop
      if exists (select 1 from cron.job where jobname = j) then perform cron.unschedule(j); end if;
    end loop;
    perform cron.schedule('ladaat-mail-day', '0 16 * * 0-4', $c$select public.mail_call('day')$c$);
    perform cron.schedule('ladaat-mail-day-fri', '0 8 * * 5', $c$select public.mail_call('day')$c$);
    perform cron.schedule('ladaat-mail-day-sat', '0 19 * * 6', $c$select public.mail_call('day')$c$);
    perform cron.schedule('ladaat-mail-week', '30 16 * * 4', $c$select public.mail_call('week')$c$);
    perform cron.schedule('ladaat-week-prep', '*/2 * * * 2,3,4', $c$select public.mail_call('weekprep') where public.weekly_personal_pending()$c$);
    perform cron.alter_job(jobid, schedule := '*/10 * * * *') from cron.job where jobname = 'ladaat-mail-invites';
  end if;
end $$;

create or replace function public.weekly_personal_window(at timestamptz default now(), out period date, out w_from timestamptz, out w_to timestamptz)
language sql stable set search_path = public as $$
  with d as (select (at at time zone 'Asia/Jerusalem')::date as today)
  select thu, ((thu - 2)::timestamp + time '07:00') at time zone 'Asia/Jerusalem', (thu::timestamp + time '16:00') at time zone 'Asia/Jerusalem'
  from (select today + ((4 - extract(dow from today)::int + 7) % 7) as thu from d) x;
$$;

drop function if exists public.israel_hour(timestamptz);

select 'עדכון 190 בוטל' as status;
