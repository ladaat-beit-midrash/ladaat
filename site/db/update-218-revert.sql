-- revert update-218: "שאלות פתוחות" with the AI
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') and exists (select 1 from cron.job where jobname = 'ladaat-open-q') then
    perform cron.unschedule('ladaat-open-q');
  end if;
end $$;
drop function if exists public.open_q_call();
drop function if exists public.open_q_save(text, uuid, boolean, int, text, text);
drop function if exists public.open_q_candidates(text, int);
drop table if exists public.open_questions;
