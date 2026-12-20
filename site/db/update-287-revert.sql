-- לדעת · update 287 revert: מסיר את שבוע ראשון לחבר חדש. התראות פעמון שכבר נשלחו (kind welcomeweek) ומיילים שיצאו נשארים; לא נשלח דבר חדש.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'ladaat-first-week';
  end if;
end $$;
drop function if exists public.first_week_call();
drop function if exists public.first_week_run(boolean, boolean, uuid);
drop function if exists public.first_week_text(text, text, text, text, text);
drop function if exists public.first_week_pick(uuid, uuid);
drop table if exists public.first_week_sent;
delete from public.settings where key = 'first_week';
select 'עדכון 287 בוטל' as status;
