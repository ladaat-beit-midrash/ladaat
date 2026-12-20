-- revert of update-289 ("ספריית בירורים"): the daily run, the functions and the tables. The discussions themselves are not touched;
-- the summaries (drafts and approved) are deleted with the table.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if exists (select 1 from cron.job where jobname = 'ladaat-beirur-offer') then
      perform cron.unschedule('ladaat-beirur-offer');
    end if;
  end if;
end $$;
drop function if exists public.beirur_withdraw(uuid);
drop function if exists public.beirur_approve(uuid);
drop function if exists public.beirur_domain(uuid, text);
drop function if exists public.beirur_edit(uuid, jsonb, text);
drop function if exists public.beirur_decline(uuid);
drop function if exists public.beirur_guard(uuid);
drop function if exists public.beirur_draft_release(uuid);
drop function if exists public.beirur_draft_save(uuid, jsonb, text, text, int);
drop function if exists public.beirur_draft_claim(uuid, uuid);
drop function if exists public.beirur_offer_call();
drop function if exists public.beirur_offer_run(int);
drop table if exists public.beirur_library;
drop function if exists public.beirur_data_ok(jsonb);
drop function if exists public.beirur_tag_domain(text[]);
drop function if exists public.beirur_can(uuid);
drop function if exists public.beirur_place_ok(uuid);
drop table if exists public.beirur_owners;
-- the notices already sent stay in the bell (kind beirur); they open the discussion
