-- ביטול update-120: מונה ההוצאה של aiteam. הפונקציה aiteam מסרבת לכל קריאה ל-Cerebras ול-Gemini בלי המונה.
drop function if exists public.aiteam_take(text, numeric, numeric);
drop function if exists public.aiteam_settle(text, numeric);
drop function if exists public.aiteam_stop(text, text);
drop table if exists public.aiteam_spend;
select 'עדכון 120 בוטל' as status;
