-- ============================================================================
-- לדעת · update 9: the AI assistant on the real site (site/functions/ai).
-- The server function records every AI call and takes its credits from the member, in one step.
-- A call that went to Gemini's free tier is recorded with 0 credits and $0, so the management sees it too.
-- No member and no admin can call it from a browser.
-- To undo: drop function public.ai_charge(uuid, text, int, numeric, int, int, text); alter table public.ai_usage drop column provider;
-- ============================================================================
alter table public.ai_usage add column if not exists provider text not null default 'claude';

create or replace function public.ai_charge(member uuid, kind text, credits int, usd numeric, tin int, tout int, provider text)
returns int
language plpgsql security definer set search_path = public as $$
declare nb int;
begin
  insert into ai_usage (member_id, kind, credits, cost_usd, input_tokens, output_tokens, provider)
    values (member, kind, credits, usd, tin, tout, provider);
  -- a longer answer than usual may take the balance below zero; the next purchase settles it
  insert into credit_balances (member_id, balance) values (member, -credits)
    on conflict (member_id) do update set balance = credit_balances.balance - ai_charge.credits
    returning balance into nb;
  return nb;
end $$;
revoke all on function public.ai_charge(uuid, text, int, numeric, int, int, text) from public, anon, authenticated;
grant execute on function public.ai_charge(uuid, text, int, numeric, int, int, text) to service_role;
