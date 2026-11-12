-- לדעת · ביטול update 99 (המשגיח וועדת הפיקוח)
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(j.jobname) from cron.job j where j.jobname in ('ladaat-guard-sweep', 'ladaat-guard-night', 'ladaat-guard-week', 'ladaat-guard-voice');
  end if;
end $$;
drop function if exists public.guard_call(text);
drop function if exists public.week_quote();
drop function if exists public.home_quote();
drop function if exists public.guard_put(text, text, jsonb);
drop function if exists public.guard_threads(text, int);
drop function if exists public.guard_examples(text, int);
drop function if exists public.guard_model_used(text, text);
drop function if exists public.guard_voice_refresh();
drop table if exists public.guard_voice;
drop function if exists public.guard_history(text, uuid[]);
drop function if exists public.guard_pending(text, text, int);
drop function if exists public.guard_key_ok(text);
drop function if exists public.guard_report(uuid, text);
drop function if exists public.guard_decide(bigint, text, text);
drop function if exists public.guard_open_count();
drop function if exists public.guard_queue(text, int);
drop table if exists public.moderation_queue;
drop function if exists public.guard_sees(uuid, uuid);
drop function if exists public.guard_married(uuid, uuid);
drop table if exists public.guard_seen;
drop function if exists public.guard_committee_set(uuid, boolean);
drop function if exists public.guard_committee_list();
drop function if exists public.is_guard();
drop table if exists public.guard_committee;
select 'עדכון 99 בוטל' as status;
