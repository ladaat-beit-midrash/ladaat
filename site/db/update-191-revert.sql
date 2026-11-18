-- ביטול update-191
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.alter_job(jobid, command := 'select public.inactive_check()') from cron.job where jobname = 'ladaat-inactive';
  end if;
end $$;

select 'עדכון 191 בוטל' as status;
