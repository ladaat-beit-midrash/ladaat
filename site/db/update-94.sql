-- לדעת · update 94: משפטים שחברים מציעים לראש דף הבית (12.11.2026)
--  בראש דף הבית מתחלף משפט מחז"ל, מהזוהר, מהחסידות ומהמוסר (המאגר הקבוע בקוד, MONTH_LINE). חבר יכול להציע משפט ומקור:
--  השורה נכנסת ל-inspire_lines במצב 'pending', ורק אחרי אישור ההנהלה היא נכנסת לסבב.
--  מי רואה: כל חבר רואה משפטים מאושרים ואת ההצעות שלו; ההנהלה רואה הכול, מאשרת, דוחה ומוחקת.
--  חבר מוסיף רק בשמו ורק במצב "ממתין", ועד 5 הצעות ממתינות בבת אחת.
-- אפשר להריץ פעמיים. ביטול: update-94-revert.sql

create table if not exists public.inspire_lines (
  id          uuid primary key default gen_random_uuid(),
  text        text not null check (char_length(btrim(text)) between 4 and 300),
  source      text not null check (char_length(btrim(source)) between 2 and 120),
  status      text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_by  uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  decided_by  uuid references public.profiles(id) on delete set null,
  decided_at  timestamptz
);
create index if not exists inspire_lines_status on public.inspire_lines (status);

alter table public.inspire_lines enable row level security;
revoke all on public.inspire_lines from anon, public;
grant select, insert, update, delete on public.inspire_lines to authenticated;

drop policy if exists "see lines" on public.inspire_lines;
create policy "see lines" on public.inspire_lines for select to authenticated
  using (public.is_member() and (status = 'approved' or created_by = auth.uid() or public.is_admin()));
drop policy if exists "suggest a line" on public.inspire_lines;
create policy "suggest a line" on public.inspire_lines for insert to authenticated
  with check (public.is_member() and created_by = auth.uid() and status = 'pending' and decided_by is null);
drop policy if exists "management decides" on public.inspire_lines;
create policy "management decides" on public.inspire_lines for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists "management removes" on public.inspire_lines;
create policy "management removes" on public.inspire_lines for delete to authenticated
  using (public.is_admin() or (created_by = auth.uid() and status = 'pending'));

-- the dates and the decider are kept by the database; at most five suggestions waiting from one member
create or replace function public.inspire_lines_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if (select count(*) from inspire_lines where created_by = new.created_by and status = 'pending') >= 5 then
      raise exception 'too many waiting' using errcode = '22023';
    end if;
    new.created_at := now(); new.decided_by := null; new.decided_at := null;
  else
    new.created_by := old.created_by; new.created_at := old.created_at;
    if new.status is distinct from old.status then new.decided_by := auth.uid(); new.decided_at := now(); end if;
  end if;
  new.text := btrim(new.text); new.source := btrim(new.source);
  return new;
end $$;
revoke all on function public.inspire_lines_guard() from public, anon, authenticated;
drop trigger if exists inspire_lines_guard on public.inspire_lines;
create trigger inspire_lines_guard before insert or update on public.inspire_lines
  for each row execute function public.inspire_lines_guard();

select 'עדכון 94 הותקן' as status;
