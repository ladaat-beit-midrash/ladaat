-- ביטול update-194
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') and exists (select 1 from cron.job where jobname = 'ladaat-drift') then
    perform cron.unschedule('ladaat-drift');
  end if;
end $$;
drop function if exists public.drift_check(boolean, int);
drop function if exists public.member_last_seen(uuid);
drop table if exists public.drift_notes;

select 'עדכון 194 בוטל' as status;
