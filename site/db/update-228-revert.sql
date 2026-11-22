-- revert update-228: a line of blessing for a new member
drop trigger if exists welcome_invite_new_member on public.profiles;
drop function if exists public.welcome_invite_new_member();
drop function if exists public.welcome_invite(uuid);
drop function if exists public.welcome_line_write(uuid, text);
drop function if exists public.welcome_lines_for_me();
drop table if exists public.welcome_lines;
-- the notices already sent stay in the bell; they open nothing once the table is gone
