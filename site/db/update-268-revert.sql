-- ביטול update-268: ההצעה להעביר שאלה מהצ'אט הפרטי לבית המדרש. נמחקות הטבלאות, הפונקציות ומשימת השבוע (ההחלטות שנשמרו הולכות איתן)
begin;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then perform cron.unschedule(jobname) from cron.job where jobname = 'ladaat-share-tuning'; end if;
end $$;
drop function if exists public.share_offer_make(uuid, uuid, jsonb);
drop function if exists public.share_offer_decide(uuid, text);
drop function if exists public.share_offer_published(uuid, text);
drop function if exists public.share_offer_mine();
drop function if exists public.share_tuning_run();
drop function if exists public.share_tuning_admin(boolean, boolean, text, int);
drop function if exists public.share_stats();
drop table if exists public.share_offers;
drop table if exists public.share_offer_agg;
drop table if exists public.share_tuning;
drop table if exists public.share_fit_cache;
drop table if exists public.share_fit_use;
commit;
