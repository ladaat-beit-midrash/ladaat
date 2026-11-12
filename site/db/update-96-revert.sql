-- לדעת · ביטול update 96 (שלב הכיול של המשגיח)
drop function if exists public.guard_dry_call(text, int, int);
drop function if exists public.guard_dry_put(text, text, int, text, jsonb, jsonb, jsonb, text);
drop function if exists public.guard_source(text, int, int);
drop table if exists public.guard_dry;
select 'עדכון 96 בוטל' as status;
