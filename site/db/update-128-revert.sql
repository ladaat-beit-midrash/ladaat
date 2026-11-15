-- ביטול update-128: הטיוטות בשרת נמחקות; מה שבדפדפן של כל חבר נשאר שם
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'ladaat-drafts-sweep';
  end if;
end $$;
drop function if exists public.member_drafts_sweep();
drop table if exists public.member_drafts;
drop function if exists public.member_drafts_cap();
select 'עדכון 128 בוטל' as status;
