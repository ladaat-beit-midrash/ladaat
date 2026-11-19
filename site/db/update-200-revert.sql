-- revert update-200: the weekly page's function and the manager's weekly notes
drop function if exists public.admin_week(timestamptz);
drop table if exists public.weekly_notes;
