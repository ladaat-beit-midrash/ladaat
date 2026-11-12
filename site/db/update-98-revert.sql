-- לדעת · ביטול update 98 (הרוח הפוסט-מודרנית). ההערות בשוליים, ״מחשבה בתהליך״, ״איך זה נוגע בי״, ״שבעים פנים״ ו״תיקו״ נמחקים.
drop function if exists public.thread_corpus();
drop trigger if exists guard_teiku on public.threads;
drop function if exists public.guard_teiku();
alter table public.threads drop constraint if exists threads_teiku_ok;
alter table public.threads drop column if exists teiku;
alter table public.threads drop column if exists faces;
alter table public.posts drop constraint if exists posts_heart_ok;
alter table public.posts drop column if exists heart;
alter table public.posts drop constraint if exists posts_mood_ok;
alter table public.posts drop column if exists mood;
drop table if exists public.margin_notes;
drop function if exists public.margin_notes_guard();
select 'עדכון 98 בוטל' as status;
