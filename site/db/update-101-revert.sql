-- לדעת · ביטול update 101 (״דיונים קרובים״ לפי התוכן)
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') and exists (select 1 from cron.job where jobname = 'ladaat-related') then
    perform cron.unschedule('ladaat-related');
  end if;
end $$;
drop function if exists public.related_call();
drop function if exists public.related_threads(uuid);
drop table if exists public.thread_links;
drop table if exists public.thread_vectors;
select 'עדכון 101 בוטל' as status;
