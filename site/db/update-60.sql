-- ============================================================================
-- לדעת · update 60: the automatic AI tasks no longer use up a member's own free quota (סריקת-תקלות.md, ממצא 5)
--   The check of each new open message ("flag") runs in the browser of whoever wrote it, and the server records it in that
--   member's name. Until now ai_gemini_today counted it in "mine", so a member who wrote 15 open messages in a day was refused
--   every free request of his own ("הגעת למכסה היומית שלך"). The automatic tasks (flag, tags, learn, chazara, advise) still count
--   in the site's total and in the per-minute count, as before; only the member's own share leaves them out.
--   The list of automatic tasks is the same as AUTO_KINDS in site/functions/ai/index.ts.
-- Undo: update-60-revert.sql
-- ============================================================================

create or replace function public.ai_gemini_today(member uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with d as (select (date_trunc('day', now() at time zone 'America/Los_Angeles') at time zone 'America/Los_Angeles') as start)
  select jsonb_build_object(
    'total',  (select count(*) from ai_usage, d where provider = 'gemini' and created_at >= d.start),
    'mine',   (select count(*) from ai_usage, d where provider = 'gemini' and created_at >= d.start and member_id = member
                 and kind not in ('flag', 'tags', 'learn', 'chazara', 'advise')),
    'minute', (select count(*) from ai_usage where provider = 'gemini' and created_at >= now() - interval '1 minute'));
$$;
revoke all on function public.ai_gemini_today(uuid) from public, anon, authenticated;
grant execute on function public.ai_gemini_today(uuid) to service_role;

select 'עדכון 60 הותקן' as status;
