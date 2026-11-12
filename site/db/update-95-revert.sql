-- לדעת · ביטול update 95: חזרה לאישור ההנהלה לפני שמשפט נכנס לסבב (כמו update-94)
alter table public.inspire_lines alter column status set default 'pending';
drop policy if exists "suggest a line" on public.inspire_lines;
create policy "suggest a line" on public.inspire_lines for insert to authenticated
  with check (public.is_member() and created_by = auth.uid() and status = 'pending' and decided_by is null);
drop policy if exists "management removes" on public.inspire_lines;
create policy "management removes" on public.inspire_lines for delete to authenticated
  using (public.is_admin() or (created_by = auth.uid() and status = 'pending'));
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
select 'עדכון 95 בוטל' as status;
