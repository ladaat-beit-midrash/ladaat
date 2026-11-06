-- לדעת · undo update 22: no monthly cap (the index from update 14 stays)
drop function if exists public.ai_claude_month_usd();
update public.settings set value = value - 'cap_usd' where key = 'billing';
