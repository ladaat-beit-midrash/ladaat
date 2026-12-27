-- ביטול update-294
drop trigger if exists gist_drop_on_removal on public.posts;
drop function if exists public.gist_drop_on_removal();
drop function if exists public.gist_save(uuid, text, int, text);
drop function if exists public.gist_claim(int);
drop table if exists public.thread_gist;
drop trigger if exists gist_consent_join on public.space_members;
drop function if exists public.gist_consent_on_join();
drop function if exists public.gist_consent_set(uuid, boolean);
drop function if exists public.gist_consent_state(uuid);
drop function if exists private.gist_member(uuid);
drop function if exists private.gist_consented(uuid);
drop table if exists public.space_gist_consent;
select 'עדכון 294 בוטל' as status;
