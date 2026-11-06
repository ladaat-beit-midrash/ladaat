-- ============================================================================
-- לדעת · update 14: the AI on two providers (משרד\סיכומים\AI.md), on Moshe's instruction
-- "בדברים הפשוטים ... גמיני, ובדברים המורכבים ... חיבור לאנתרופיק"
--   1. ai_cache: answers made once and shown to everyone (the daily review questions)
--   2. posts: only the server (site/functions/ai) writes a post in the AI's name. A member can no longer
--      insert or edit a post marked by_ai, so nobody can pass off their own text as the AI's (security L7)
--   3. ai_gemini_today(member): how much of Gemini's free daily quota was used, for the server's caps.
--      Google's day starts at midnight Pacific time, so that is the day counted here
-- Undo: update-14-revert.sql
-- ============================================================================

-- 1 -------------------------------------------------------------------------
create table if not exists public.ai_cache (
  key         text primary key,                   -- for example 'chazara:2026-10-28'
  text        text not null,
  provider    text not null default 'gemini',
  created_at  timestamptz not null default now()
);
alter table public.ai_cache enable row level security;
drop policy if exists "members read" on public.ai_cache;
create policy "members read" on public.ai_cache for select using (public.is_member());

-- 2 -------------------------------------------------------------------------
drop policy if exists "write a post" on public.posts;
create policy "write a post" on public.posts for insert with check (
  public.can_see_space(space_id) and author = auth.uid() and not by_ai);
drop policy if exists "edit or delete own post" on public.posts;
create policy "edit or delete own post" on public.posts for update using (
  public.can_see_space(space_id) and author = auth.uid() and not by_ai);

-- 3 -------------------------------------------------------------------------
create index if not exists ai_usage_provider_time on public.ai_usage (provider, created_at);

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
