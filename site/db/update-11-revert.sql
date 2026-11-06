-- undoes update-11.sql: removes the spaces and notifications guards and the from_member column
drop trigger if exists guard_space on public.spaces;
drop function if exists public.guard_space();
drop trigger if exists guard_notification on public.notifications;
drop function if exists public.guard_notification();
alter table public.notifications drop column if exists from_member;
