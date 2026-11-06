-- ============================================================================
-- לדעת · update 7: buying credits with PayPal.
-- The server function "paypal" (site/functions/paypal) takes the money and only then calls
-- paypal_add_credits, with the server's own key. No member and no admin can call it from a browser.
-- The same PayPal payment can never add credits twice (one row per provider_ref).
-- To undo: drop function public.paypal_add_credits(uuid, int, numeric, text); drop index purchases_provider_ref;
-- ============================================================================
create unique index if not exists purchases_provider_ref on public.purchases (provider_ref) where provider_ref like 'paypal-%';

create or replace function public.paypal_add_credits(member uuid, credits int, amount numeric, ref text)
returns int   -- the member's balance after the purchase
language plpgsql security definer set search_path = public as $$
declare nb int;
begin
  if exists (select 1 from purchases where provider_ref = ref) then   -- already recorded: do nothing
    select balance into nb from credit_balances where member_id = member; return coalesce(nb, 0);
  end if;
  insert into purchases (member_id, credits, amount_ils, provider_ref, method, note)
    values (member, credits, amount, ref, 'paypal', '');
  insert into credit_balances (member_id, balance) values (member, credits)
    on conflict (member_id) do update set balance = credit_balances.balance + credits
    returning balance into nb;
  return nb;
end $$;
revoke all on function public.paypal_add_credits(uuid, int, numeric, text) from public, anon, authenticated;
grant execute on function public.paypal_add_credits(uuid, int, numeric, text) to service_role;
