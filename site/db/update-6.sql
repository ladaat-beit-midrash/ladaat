-- ============================================================================
-- לדעת · update 6: recording payments made by hand (Bit / PayBox to the owner).
-- There is no payment processor: a member pays, and the management records the payment here.
-- The credits are added on the server; a member's browser still cannot change credits.
-- A mistake is fixed with a negative amount, which is recorded and logged like any payment.
-- To undo: drop function public.admin_add_credits(uuid, numeric, text, text);
-- ============================================================================
alter table public.purchases add column if not exists method text;   -- 'bit', 'paybox', 'other'
alter table public.purchases add column if not exists note text;

create or replace function public.admin_add_credits(member uuid, amount numeric, how text, note text default '')
returns int   -- the member's new balance
language plpgsql security definer set search_path = public as $$
declare ag numeric; c int; nb int; who text;
begin
  if not public.is_admin() then raise exception 'הנהלת בית המדרש בלבד'; end if;
  if amount is null or amount = 0 or abs(amount) > 5000 then raise exception 'סכום לא תקין'; end if;
  if how not in ('bit', 'paybox', 'other') then raise exception 'אמצעי תשלום לא מוכר'; end if;
  select name into who from profiles where id = member;
  if who is null then raise exception 'החבר לא נמצא'; end if;
  -- the value of a credit is the one the management set in the pricing (settings › billing), 1 agora by default
  select coalesce(nullif((value->>'agorot')::numeric, 0), 1) into ag from settings where key = 'billing';
  ag := coalesce(ag, 1);
  c := round(amount * 100 / ag);
  insert into purchases (member_id, credits, amount_ils, provider_ref, method, note)
    values (member, c, amount, how || '-manual', how, coalesce(note, ''));
  insert into credit_balances (member_id, balance) values (member, c)
    on conflict (member_id) do update set balance = credit_balances.balance + c
    returning balance into nb;
  insert into admin_log (by_member, text)
    values (auth.uid(), case when amount > 0 then 'רשם תשלום של ' else 'רשם תיקון של ' end
      || amount || ' ₪ (' || case how when 'bit' then 'ביט' when 'paybox' then 'פייבוקס' else 'אחר' end || ') ל' || who
      || ': ' || c || ' קרדיטים' || case when coalesce(note, '') <> '' then ' · ' || note else '' end);
  return nb;
end $$;
revoke all on function public.admin_add_credits(uuid, numeric, text, text) from public, anon;
grant execute on function public.admin_add_credits(uuid, numeric, text, text) to authenticated;
