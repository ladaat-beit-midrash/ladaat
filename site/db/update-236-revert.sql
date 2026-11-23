-- ביטול update-236: מחיקת תשובה של עוזר AI בידי מי שהפעיל אותו. מנהל ממשיך למחוק כרגיל.
drop function if exists public.ai_post_delete(uuid);
select 'עדכון 236 בוטל' as status;
