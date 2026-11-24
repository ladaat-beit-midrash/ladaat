-- ביטול update-240: דיון חדש וההודעה הראשונה שלו נשלחים שוב בנפרד, וויתור על ההודעה כבר לא מוחק את הדיון. הדף ממשיך לעבוד.
drop function if exists public.open_thread(jsonb, jsonb);
drop function if exists public.drop_my_empty_thread(uuid);
select 'עדכון 240 בוטל' as status;
