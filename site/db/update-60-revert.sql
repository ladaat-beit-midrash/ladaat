-- ============================================================================
-- לדעת · undo of update 60: ai_gemini_today counts every free request of a member in "mine" again, as in update 14.
--   No data is touched.
-- ============================================================================

create or replace function public.ai_gemini_today(member uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with d as (select (date_trunc('day', now() at time zone 'America/Los_Angeles') at time zone 'America/Los_Angeles') as start)
  select jsonb_build_object(
    'total',  (select count(*) from ai_usage, d where provider = 'gemini' and created_at >= d.start),
    'mine',   (select count(*) from ai_usage, d where provider = 'gemini' and created_at >= d.start and member_id = member),
    'minute', (select count(*) from ai_usage where provider = 'gemini' and created_at >= now() - interval '1 minute'));
$$;
revoke all on function public.ai_gemini_today(uuid) from public, anon, authenticated;
grant execute on function public.ai_gemini_today(uuid) to service_role;

select 'עדכון 60 הוחזר' as status;
