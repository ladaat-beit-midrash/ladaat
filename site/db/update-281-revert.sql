-- ביטול update-281 (כתובת נוספת לכניסה). הטבלה והפונקציות נמחקות: הכתובות הנוספות הרשומות נמחקות איתן, וכל חבר נכנס שוב רק בכתובת שלו.
begin;
drop function if exists public.alt_login_take(text);
drop function if exists public.admin_login_email_drop(uuid);
drop function if exists public.admin_login_email_set(uuid, text);
drop function if exists public.admin_login_emails();
drop table if exists public.login_emails;
commit;
select 'עדכון 281 בוטל' as status;
