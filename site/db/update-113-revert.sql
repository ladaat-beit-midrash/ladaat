-- לדעת · ביטול update 113: no chaining; only the four-hour slots of update-112
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(j.jobname) from cron.job j where j.jobname = 'ladaat-guard-more';
  end if;
end $$;
drop function if exists public.guard_more(text, boolean);
drop table if exists public.guard_state;
select 'עדכון 113 בוטל' as status;
