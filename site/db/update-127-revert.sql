-- ביטול update-127: הניקוי היומי נעצר (מה שכבר נמחק לא חוזר)
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'ladaat-retention';
  end if;
end $$;
drop function if exists public.retention_sweep();
select 'עדכון 127 בוטל' as status;
