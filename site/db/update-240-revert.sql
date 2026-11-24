-- ביטול update-240: ויתור על ההודעה הראשונה כבר לא מוחק את הדיון הריק. הדף ממשיך לעבוד, והקריאה נכשלת בשקט.
drop function if exists public.drop_my_empty_thread(uuid);
select 'עדכון 240 בוטל' as status;
