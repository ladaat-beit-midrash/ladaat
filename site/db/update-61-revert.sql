-- undoes update-61.sql. Suggestions waiting for approval are lost with the column.
drop trigger if exists guard_tag_suggest on public.threads;
drop function if exists public.guard_tag_suggest();
alter table public.threads drop column if exists tag_suggest;
