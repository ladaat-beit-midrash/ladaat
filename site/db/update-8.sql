-- ============================================================================
-- לדעת · update 8: the credit pool. The site never sells more credits than the beit midrash has
-- prepaid at Anthropic. The management adds to the pool after each top-up; every sale (PayPal or a
-- payment recorded by hand) takes from it on the server. Every change is written in the log.
-- No pool row = no cap yet (sales are not limited until the management sets the pool the first time).
-- To undo: drop table public.credit_pool cascade; then run update-6 and update-7 again.
-- ============================================================================
create table if not exists public.credit_pool (
  id          int primary key default 1 check (id = 1),     -- a single row
  credits     int not null default 0,
  last_topup  int not null default 0,                       -- the size of the last top-up, for the "running low" warning
  updated_at  timestamptz not null default now()
);
alter table public.credit_pool enable row level security;
drop policy if exists "management reads the pool" on public.credit_pool;
create policy "management reads the pool" on public.credit_pool for select using (public.is_admin());

-- how many credits are left to sell (null = no cap); members see only this number, for "sold out" in the buy window
create or replace function public.credit_pool_left() returns int
language sql stable security definer set search_path = public as $$
  select credits from credit_pool where id = 1;
$$;
grant execute on function public.credit_pool_left() to authenticated, service_role;

-- every member of the management hears about it
create or replace function public.notify_admins(msg text) returns void
language sql security definer set search_path = public as $$
  insert into notifications (to_member, kind, text, target)
    select id, 'admin', msg, '{"s":"__ledger"}'::jsonb from profiles where is_admin;
$$;
revoke all on function public.notify_admins(text) from public, anon, authenticated;

-- takes a sale from the pool (a negative number gives back); warns the management when it runs low or out
create or replace function public.pool_take(n int) returns void
language plpgsql security definer set search_path = public as $$
declare p credit_pool;
begin
  update credit_pool set credits = credits - n, updated_at = now() where id = 1 returning * into p;
  if p.id is null or n <= 0 then return; end if;
  if p.credits <= 0 then
    perform notify_admins('מכסת הקרדיטים אזלה. טענו באנתרופיק והוסיפו למכסה בקופת הקרדיטים.');
  elsif p.last_topup > 0 and p.credits < p.last_topup * 0.2 and p.credits + n >= p.last_topup * 0.2 then
    perform notify_admins('מכסת הקרדיטים מתקרבת לסוף: נשארו ' || p.credits || ' קרדיטים.');
  end if;
end $$;
revoke all on function public.pool_take(int) from public, anon, authenticated;

-- the management adds to the pool after loading money at Anthropic (or fixes it with a negative number)
create or replace function public.admin_pool_add(n int, note text default '') returns int
language plpgsql security definer set search_path = public as $$
declare nb int;
begin
  if not public.is_admin() then raise exception 'הנהלת בית המדרש בלבד'; end if;
  if n is null or n = 0 then raise exception 'מספר לא תקין'; end if;
  insert into credit_pool (id, credits, last_topup) values (1, n, greatest(n, 0))
    on conflict (id) do update set credits = credit_pool.credits + n,
      last_topup = case when n > 0 then n else credit_pool.last_topup end, updated_at = now()
    returning credits into nb;
  insert into admin_log (by_member, text)
    values (auth.uid(), case when n > 0 then 'הוסיף למכסת הקרדיטים ' else 'הוריד ממכסת הקרדיטים ' end || abs(n)
      || ' (נשארו ' || nb || ')' || case when coalesce(note, '') <> '' then ' · ' || note else '' end);
  return nb;
end $$;
revoke all on function public.admin_pool_add(int, text) from public, anon;
grant execute on function public.admin_pool_add(int, text) to authenticated;

-- a payment recorded by hand: as in update 6, and now refused when the pool does not have enough
create or replace function public.admin_add_credits(member uuid, amount numeric, how text, note text default '')
returns int
language plpgsql security definer set search_path = public as $$
declare ag numeric; c int; nb int; who text; left_ int;
begin
  if not public.is_admin() then raise exception 'הנהלת בית המדרש בלבד'; end if;
  if amount is null or amount = 0 or abs(amount) > 5000 then raise exception 'סכום לא תקין'; end if;
  if how not in ('bit', 'paybox', 'other') then raise exception 'אמצעי תשלום לא מוכר'; end if;
  select name into who from profiles where id = member;
  if who is null then raise exception 'החבר לא נמצא'; end if;
  select coalesce(nullif((value->>'agorot')::numeric, 0), 1) into ag from settings where key = 'billing';
  ag := coalesce(ag, 1);
  c := round(amount * 100 / ag);
  select credits into left_ from credit_pool where id = 1 for update;
  if c > 0 and left_ is not null and left_ < c then
    raise exception 'במכסה נשארו רק % קרדיטים. טענו באנתרופיק והוסיפו למכסה קודם', left_;
  end if;
  insert into purchases (member_id, credits, amount_ils, provider_ref, method, note)
    values (member, c, amount, how || '-manual', how, coalesce(note, ''));
  insert into credit_balances (member_id, balance) values (member, c)
    on conflict (member_id) do update set balance = credit_balances.balance + c
    returning balance into nb;
  perform pool_take(c);
  insert into admin_log (by_member, text)
    values (auth.uid(), case when amount > 0 then 'רשם תשלום של ' else 'רשם תיקון של ' end
      || amount || ' ₪ (' || case how when 'bit' then 'ביט' when 'paybox' then 'פייבוקס' else 'אחר' end || ') ל' || who
      || ': ' || c || ' קרדיטים' || case when coalesce(note, '') <> '' then ' · ' || note else '' end);
  return nb;
end $$;

-- a PayPal sale: the pool was checked before the order was made; the money is already taken here,
-- so the credits are always given, and the pool may dip below zero (the management is told)
create or replace function public.paypal_add_credits(member uuid, credits int, amount numeric, ref text)
returns int
language plpgsql security definer set search_path = public as $$
declare nb int;
begin
  if exists (select 1 from purchases where provider_ref = ref) then
    select balance into nb from credit_balances where member_id = member; return coalesce(nb, 0);
  end if;
  insert into purchases (member_id, credits, amount_ils, provider_ref, method, note)
    values (member, credits, amount, ref, 'paypal', '');
  insert into credit_balances (member_id, balance) values (member, credits)
    on conflict (member_id) do update set balance = credit_balances.balance + paypal_add_credits.credits
    returning balance into nb;
  perform pool_take(credits);
  return nb;
end $$;
revoke all on function public.paypal_add_credits(uuid, int, numeric, text) from public, anon, authenticated;
grant execute on function public.paypal_add_credits(uuid, int, numeric, text) to service_role;
