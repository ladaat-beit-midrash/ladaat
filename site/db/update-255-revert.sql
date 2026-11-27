-- revert of update-255 ("שאלה שלא נענתה"): the daily run, its functions and its table. The answers already written stay as messages.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') and exists (select 1 from cron.job where jobname = 'ladaat-ai-unanswered') then
    perform cron.unschedule('ladaat-ai-unanswered');
  end if;
end $$;
drop function if exists public.ai_unanswered_call();
drop function if exists public.ai_unanswered_mark(text, uuid, text, uuid);
drop function if exists public.ai_unanswered_candidates(text, int);
drop table if exists public.ai_unanswered;
