-- ביטול update-192
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') and exists (select 1 from cron.job where jobname = 'ladaat-serious-scan') then
    perform cron.unschedule('ladaat-serious-scan');
  end if;
end $$;
drop function if exists public.serious_scan(boolean);
drop table if exists public.serious_alerts;

select 'עדכון 192 בוטל' as status;
