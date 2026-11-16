-- revert update-131: no automatic welcome; the welcomes already made are removed
drop trigger if exists welcome_new_member on public.profiles;
drop function if exists public.welcome_new_member();
delete from public.simchas where kind = 'welcome';
alter table public.simchas drop constraint if exists simchas_kind_check;
alter table public.simchas add constraint simchas_kind_check check (kind in ('birth', 'wedding', 'barmitzva', 'siyum', 'other'));
