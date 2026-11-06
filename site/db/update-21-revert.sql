-- לדעת · undo update 21: the sandbox purchases come back, with their credits; the pool gives back what update 21 returned
update public.credit_pool set credits = credits - coalesce((
    select sum(p.credits) from public.purchases_sandbox_backup p, public.settings s
    where s.key = 'billing' and s.value ? 'prepay'
      and extract(epoch from p.created_at) * 1000 >= (s.value->'prepay'->>'at')::numeric), 0),
  updated_at = now()
  where id = 1;
insert into public.credit_balances (member_id, balance)
  select member_id, sum(credits) from public.purchases_sandbox_backup group by member_id
  on conflict (member_id) do update set balance = credit_balances.balance + excluded.balance;
insert into public.purchases select * from public.purchases_sandbox_backup on conflict do nothing;
drop table public.purchases_sandbox_backup;
