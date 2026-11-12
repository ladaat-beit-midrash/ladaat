-- לדעת · ביטול update 94: מוחק את טבלת המשפטים שחברים הציעו
drop table if exists public.inspire_lines;
drop function if exists public.inspire_lines_guard();
select 'עדכון 94 בוטל' as status;
