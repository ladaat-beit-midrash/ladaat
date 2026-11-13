-- לדעת · ביטול update 115: the database takes the time the page sends, as before; received_at is dropped
drop trigger if exists post_written_at on public.posts;
drop function if exists public.post_written_at();
alter table public.posts drop column if exists received_at;
select 'עדכון 115 בוטל' as status;
