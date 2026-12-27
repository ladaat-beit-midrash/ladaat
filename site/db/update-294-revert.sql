-- ביטול update-294
drop trigger if exists gist_drop_on_removal on public.posts;
drop function if exists public.gist_drop_on_removal();
drop function if exists public.gist_save(uuid, text, int, text);
drop function if exists public.gist_claim(int);
drop table if exists public.thread_gist;
select 'עדכון 294 בוטל' as status;
