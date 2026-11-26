-- ביטול update-246: הפונקציה יורדת, והחלונית בדף הניהול מראה שאין נתונים.
drop function if exists public.admin_member_activity(int);
select 'עדכון 246 בוטל' as status;
