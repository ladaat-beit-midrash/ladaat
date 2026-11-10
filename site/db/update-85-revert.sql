-- לדעת · ביטול update 85: application_status(email) נפתחת שוב, ועמודת email חוזרת לקריאה הרגילה.
grant execute on function public.application_status(text) to anon, authenticated;
grant select on public.profiles to anon, authenticated;
select 'עדכון 85 בוטל' as status;
