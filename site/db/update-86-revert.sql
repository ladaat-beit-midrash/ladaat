-- update-86-revert: ai_gemini_today as in update-60 ("monthly" counted in the member's own share again). No data is touched.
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

select 'עדכון 86 הוחזר' as status;
