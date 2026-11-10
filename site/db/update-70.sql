-- לדעת · update 70: a wedding announcement marks the groom as married (Moshe, 10.11.2026)
-- When a "wedding" simcha is announced (only by the member himself or by the management: update-28's insert rule), his marital
-- status becomes married, quietly: nothing is shown to anyone, and a single never learns of the married-only content (update-57).
-- Everyone without a mark stays single, as before. A mark the management set by hand to "not married" is changed too, since the
-- wedding is newer. Removing the simcha does not undo the status; the management changes it in ניהול if needed.
-- Undo: update-70-revert.sql
create or replace function public.simcha_wedding_marks() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'wedding' then
    insert into member_marital (member_id, married, set_by, set_at) values (new.member_id, true, new.created_by, now())
      on conflict (member_id) do update set married = true, set_by = excluded.set_by, set_at = now();
  end if;
  return new;
end $$;
revoke all on function public.simcha_wedding_marks() from public, anon, authenticated;

drop trigger if exists simcha_wedding_marks on public.simchas;
create trigger simcha_wedding_marks after insert on public.simchas
  for each row execute function public.simcha_wedding_marks();
