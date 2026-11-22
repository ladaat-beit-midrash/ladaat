-- ביטול update-230
drop function if exists public.ai_fail_post(uuid, uuid, text);
select 'עדכון 230 בוטל' as status;
