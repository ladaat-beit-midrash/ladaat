-- undo update-87: passwords of unconfirmed accounts are kept again
drop trigger if exists no_password_before_proof on auth.users;
drop function if exists public.no_password_before_proof();
select 'עדכון 87 בוטל' as status;
