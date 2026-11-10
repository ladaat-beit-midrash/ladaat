-- לדעת · ביטול update 77: הפסקאות האישיות של המייל השבועי נמחקות, והמתזמן נעצר.
select cron.unschedule('ladaat-week-prep') where exists (select 1 from cron.job where jobname = 'ladaat-week-prep');
drop function if exists public.weekly_personal_pending();
drop function if exists public.weekly_personal_due(text, int);
drop function if exists public.weekly_personal_rows(int, timestamptz);
drop function if exists public.weekly_personal_window(timestamptz);
drop table if exists public.weekly_personal;

select 'עדכון 77 בוטל' as status;
