-- update-86: the monthly summaries (general and "הפורומים שלך", AI kind "monthly") no longer use up the personal free quota of the admin they are
-- recorded under. "monthly" joined AUTO_KINDS in site/functions/ai, but update-60 still counted it in "mine", so every summary written on a visit
-- came off the first admin's own 15 a day. It still counts in the site's total and the per-minute count, as before.
-- Undo: update-86-revert.sql (back to update-60).
create or replace function public.ai_gemini_today(member uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with d as (select (date_trunc('day', now() at time zone 'America/Los_Angeles') at time zone 'America/Los_Angeles') as start)
  select jsonb_build_object(
    'total',  (select count(*) from ai_usage, d where provider = 'gemini' and created_at >= d.start),
    'mine',   (select count(*) from ai_usage, d where provider = 'gemini' and created_at >= d.start and member_id = member
                 and kind not in ('flag', 'tags', 'learn', 'chazara', 'advise', 'monthly')),
    'minute', (select count(*) from ai_usage where provider = 'gemini' and created_at >= now() - interval '1 minute'));
$$;
revoke all on function public.ai_gemini_today(uuid) from public, anon, authenticated;
grant execute on function public.ai_gemini_today(uuid) to service_role;

select 'עדכון 86 הותקן' as status;
