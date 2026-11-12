-- לדעת · ביטול update 105
drop policy if exists "write only with a full profile" on public.posts;
drop policy if exists "open only with a full profile" on public.threads;
alter table public.applications drop constraint if exists applications_about_me;
drop function if exists public.my_profile_needed();
drop function if exists public.profile_ok(uuid);
select 'עדכון 105 בוטל' as status;
