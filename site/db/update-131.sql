-- update-131 (Moshe 16.11.2026): "ברוך הבא" for a new member.
-- A member's account, made at the first sign-in after approval, brings a welcome to the beit midrash: a simcha of the kind 'welcome'.
-- Every other member sees it once on the next visit, with a button "ברוך הבא" (a row in simcha_wishes, as with mazal tov), and the
-- new member sees who welcomed him. Made by the database itself, so it never depends on who approved or on which page.
alter table public.simchas drop constraint if exists simchas_kind_check;
alter table public.simchas add constraint simchas_kind_check check (kind in ('birth', 'wedding', 'barmitzva', 'siyum', 'other', 'welcome'));

create or replace function public.welcome_new_member() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.simchas (member_id, kind, text, created_by) values (new.id, 'welcome', '', new.id);
  return new;
exception when others then
  return new;   -- a welcome that could not be written never stops an account from being made
end $$;
revoke all on function public.welcome_new_member() from public, anon, authenticated;

drop trigger if exists welcome_new_member on public.profiles;
create trigger welcome_new_member after insert on public.profiles for each row execute function public.welcome_new_member();
