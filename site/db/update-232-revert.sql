-- ביטול update-232: ai_fail_post חוזר לנוסח של update-230 (להריץ שוב את update-230.sql), וטבלת הפתקים יורדת
drop table if exists public.ai_notes_sent;
select 'עדכון 232 בוטל. להריץ שוב את update-230.sql' as status;
