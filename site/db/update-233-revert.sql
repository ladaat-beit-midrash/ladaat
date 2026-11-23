-- ביטול update-233
drop function if exists public.contact_fixed(uuid, text);
alter table public.contacts drop column if exists fixed_at, drop column if exists fixed_post;
select 'עדכון 233 בוטל' as status;
