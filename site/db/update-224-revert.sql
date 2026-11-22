-- ביטול update-224: פירוט המפתחות לניהול יורד
drop function if exists public.admin_ai_keys();
select 'עדכון 224 בוטל' as status;
