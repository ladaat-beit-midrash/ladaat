-- ============================================================================
-- לדעת · update 19: every member covers the full cost (Moshe, 2026-10-28)
-- 1. The margin goes from 10% to 25%: Anthropic charges 18% VAT, so $1 really costs 3.7 × 1.18 = 4.37 ₪;
--    members now pay 3.7 × 1.25 = 4.625 ₪ per $ of tokens (the ai function reads billing.margin).
-- 2. The $5 Moshe prepaid at Anthropic becomes the credit pool, at the new price:
--    5 × fx × 1.25 × 100 / agorot = 2,312 credits. Selling them pays the prepay back.
-- 3. billing.prepay remembers the prepay, for the "החזר המקדמה" line in the ledger:
--    cost 5 × 3.7 × 1.18 = 21.83 ₪, counted from today's sales on.
-- To undo: update-19-revert.sql
-- ============================================================================
update public.settings
  set value = value || jsonb_build_object(
    'margin', 25,
    'prepay', jsonb_build_object('usd', 5, 'cost_ils', 21.83, 'at', (extract(epoch from now()) * 1000)::bigint))
  where key = 'billing';

insert into public.credit_pool (id, credits, last_topup)
  select 1, n, n from (
    select floor(5 * coalesce(nullif((value->>'fx')::numeric, 0), 3.7) * 1.25 * 100
                 / coalesce(nullif((value->>'agorot')::numeric, 0), 1))::int as n
    from public.settings where key = 'billing') x
  on conflict (id) do update set credits = credit_pool.credits + excluded.credits,
    last_topup = excluded.last_topup, updated_at = now();

-- check
select (select value->'margin' from public.settings where key = 'billing') as margin,
       (select value->'prepay' from public.settings where key = 'billing') as prepay,
       (select credits from public.credit_pool where id = 1) as pool;
