-- לדעת · ביטול עדכון 67: הפונקציה והטבלה של המתנות נמחקות. קרדיטים שכבר ניתנו נשארים ביתרות וביומן הקרדיטים (שורות purchases בשיטה gift); הם לא נגרעים.
drop function if exists public.grant_credit_gift(text, int, text, text);
drop table if exists public.credit_gifts;
select 'update 67 reverted' as status;
