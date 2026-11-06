-- Undo of update 43
alter table public.threads drop column if exists flavor;
select 'update 43 reverted' as status;
