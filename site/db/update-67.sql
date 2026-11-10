-- לדעת · update 67: מתנת קרדיטים מההנהלה (credit_gifts), והפונקציה שמעניקה אותה.
-- credit_gifts: שורה לכל מתנה לחבר. החבר קורא ומסמן "נראה" רק את השורות של עצמו; אי אפשר ליצור או למחוק מתנה מהדפדפן.
-- grant_credit_gift: רק מהשרת / מעורך ה-SQL (לא ניתנת לחברים ולא להנהלה מהדפדפן). לכל חבר (חוץ מכתובת אחת שמוחרגת) היא רושמת:
--   שורה ב-credit_gifts (לחלון התודה), שורה ב-purchases בשיטה gift וב-0 ש״ח (כך יומן הקרדיטים נשאר אמין), הוספה ליתרה, ושורה בקופת הקרדיטים (pool_take).
-- המתנה ניתנת פעם אחת לכל חבר לכל batch (provider_ref = gift-<batch>-<member>), הרצה חוזרת לא מכפילה.
-- אפשר להריץ פעמיים. ביטול: update-67-revert.sql (הקרדיטים שכבר ניתנו נשארים ביומן וביתרות)
create table if not exists public.credit_gifts (
  id         uuid primary key default gen_random_uuid(),
  member_id  uuid not null references public.profiles(id) on delete cascade,
  credits    int not null check (credits > 0),
  note       text not null default '',
  created_at timestamptz not null default now(),
  seen_at    timestamptz
);
create index if not exists credit_gifts_unseen on public.credit_gifts (member_id) where seen_at is null;
alter table public.credit_gifts enable row level security;
revoke all on public.credit_gifts from anon, authenticated;
grant select on public.credit_gifts to authenticated;
grant update (seen_at) on public.credit_gifts to authenticated;
drop policy if exists "own gifts" on public.credit_gifts;
create policy "own gifts" on public.credit_gifts for select to authenticated using (member_id = auth.uid());
drop policy if exists "own gifts seen" on public.credit_gifts;
create policy "own gifts seen" on public.credit_gifts for update to authenticated using (member_id = auth.uid()) with check (member_id = auth.uid());

create or replace function public.grant_credit_gift(batch text, n int, gift_note text, skip_email text default '')
returns int   -- how many members received it now
language plpgsql security definer set search_path = public as $$
declare m record; given int := 0; total int; left_ int; who uuid;
begin
  if n is null or n <= 0 or n > 1000 or coalesce(batch, '') = '' then raise exception 'פרטי מתנה לא תקינים'; end if;
  select count(*) * n into total from profiles p
    where lower(coalesce(p.email, '')) <> lower(coalesce(skip_email, ''))
      and not exists (select 1 from purchases x where x.provider_ref = 'gift-' || batch || '-' || p.id);
  select credits into left_ from credit_pool where id = 1 for update;
  if total > 0 and left_ is not null and left_ < total then
    raise exception 'במכסה נשארו רק % קרדיטים, והמתנה דורשת %', left_, total;
  end if;
  for m in select p.id from profiles p
    where lower(coalesce(p.email, '')) <> lower(coalesce(skip_email, ''))
      and not exists (select 1 from purchases x where x.provider_ref = 'gift-' || batch || '-' || p.id) loop
    insert into credit_gifts (member_id, credits, note) values (m.id, n, coalesce(gift_note, ''));
    insert into purchases (member_id, credits, amount_ils, provider_ref, method, note)
      values (m.id, n, 0, 'gift-' || batch || '-' || m.id, 'gift', coalesce(gift_note, ''));
    insert into credit_balances (member_id, balance) values (m.id, n)
      on conflict (member_id) do update set balance = credit_balances.balance + n;
    given := given + 1;
  end loop;
  if given > 0 then
    perform pool_take(given * n);
    select id into who from profiles where is_admin order by joined_at limit 1;
    insert into admin_log (by_member, text) values (who, 'הוענקה מתנה של ' || n || ' קרדיטים ל-' || given || ' חברים (' || batch || ')' || case when coalesce(gift_note, '') <> '' then ' · ' || gift_note else '' end);
  end if;
  return given;
end $$;
revoke all on function public.grant_credit_gift(text, int, text, text) from public, anon, authenticated;

select 'עדכון 67 הותקן' as status;
