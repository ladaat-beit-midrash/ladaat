-- לדעת · ביטול update 84. קודם מבטלים את update-85, אחרת הדף לא יקבל כתובות מייל ולא מצב של בקשה.
drop function if exists public.member_emails();
drop function if exists public.application_status_by_id(uuid);
select 'עדכון 84 בוטל' as status;
