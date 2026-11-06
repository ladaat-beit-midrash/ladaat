-- ============================================================================
-- לדעת · update 22: a monthly spending cap for the paid AI (Anthropic), Moshe 2026-10-28.
-- When this calendar month's real Anthropic cost (ai_usage.cost_usd, provider 'claude') reaches
-- billing.cap_usd, the ai function stops the Claude tasks with a polite message; Gemini goes on.
-- The management changes the cap in קופת הקרדיטים. Default $30, the same as the limit set at Anthropic.
-- The month is counted in UTC, as Anthropic counts it.
-- To undo: update-22-revert.sql
-- ============================================================================
update public.settings set value = value || '{"cap_usd": 30}'::jsonb
  where key = 'billing' and not (value ? 'cap_usd');

create index if not exists ai_usage_provider_time on public.ai_usage (provider, created_at);

-- this month's Anthropic cost in $; for the server and for the management (others get null)
create or replace function public.ai_claude_month_usd() returns numeric
language sql stable security definer set search_path = public as $$
  select case when auth.role() = 'service_role' or public.is_admin() then
    coalesce((select sum(cost_usd) from ai_usage
      where provider = 'claude' and created_at >= date_trunc('month', now() at time zone 'UTC') at time zone 'UTC'), 0)
  end;
$$;
revoke all on function public.ai_claude_month_usd() from public, anon;
grant execute on function public.ai_claude_month_usd() to authenticated, service_role;

-- check
select (select value->'cap_usd' from public.settings where key = 'billing') as cap_usd;
