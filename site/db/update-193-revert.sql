-- ביטול update-193
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') and exists (select 1 from cron.job where jobname = 'ladaat-cost-report') then
    perform cron.unschedule('ladaat-cost-report');
  end if;
end $$;
drop function if exists public.cost_report(boolean, boolean, date);
drop table if exists public.cost_reports;

select 'עדכון 193 בוטל' as status;
