-- ביטול update-124: שדות הכותב בשרשור חוזרים להיות פתוחים לכל חבר שרואה את השרשור
drop trigger if exists guard_thread_owner_fields on public.threads;
drop function if exists public.guard_thread_owner_fields();
select 'עדכון 124 בוטל' as status;
