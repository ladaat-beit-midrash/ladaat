-- לדעת · ביטול update 69: דפי המקורות של המפגשים נמחקים.
drop function if exists public.set_event_sheet(uuid, jsonb);
alter table public.events drop column if exists sheet;

select 'עדכון 69 בוטל' as status;
