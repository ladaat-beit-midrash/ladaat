-- ============================================================================
-- לדעת · update 21: remove the PayPal SANDBOX test purchases before going live.
-- Until PayPal is switched to live, every 'paypal' purchase is a sandbox test (no real money).
-- Run it only after the last sandbox test and BEFORE the first live sale.
-- - the rows are kept in purchases_sandbox_backup (for the revert);
-- - each member's balance goes down by those credits (never below 0);
-- - credits that were taken from the pool (sales after billing.prepay.at) go back to the pool,
--   so the "החזר המקדמה" line counts only real sales.
-- To undo: update-21-revert.sql
-- ============================================================================
create table if not exists public.purchases_sandbox_backup as select * from public.purchases where false;
alter table public.purchases_sandbox_backup enable row level security;   -- no policy: nobody reads it from the site

insert into public.purchases_sandbox_backup select * from public.purchases where method = 'paypal';

update public.credit_balances b set balance = greatest(0, b.balance - x.c)
  from (select member_id, sum(credits) c from public.purchases where method = 'paypal' group by member_id) x
  where b.member_id = x.member_id;

update public.credit_pool set credits = credits + coalesce((
    select sum(p.credits) from public.purchases p, public.settings s
    where p.method = 'paypal' and s.key = 'billing' and s.value ? 'prepay'
      and extract(epoch from p.created_at) * 1000 >= (s.value->'prepay'->>'at')::numeric), 0),
  updated_at = now()
  where id = 1;

delete from public.purchases where method = 'paypal';

-- check
select (select count(*) from public.purchases_sandbox_backup) as removed,
       (select count(*) from public.purchases where method = 'paypal') as paypal_left,
       (select credits from public.credit_pool where id = 1) as pool;
