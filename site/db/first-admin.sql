-- ============================================================================
-- לדעת · the first member: משה לודמיר, the management
-- Run once in Supabase › SQL Editor. It approves the address in advance, so the
-- first sign-in on the site creates the account, and it makes that account the
-- management as soon as it exists.
-- ============================================================================

insert into public.applications (name, email, bio, status, decided_at)
select 'משה לודמיר', 'ml364412435@gmail.com', 'מייסד בית המדרש', 'approved', now()
where not exists (select 1 from public.applications where lower(email) = 'ml364412435@gmail.com');

-- the founder becomes the management (and a member of the inner circle) on creation
create or replace function public.make_founder() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if lower(new.email) = 'ml364412435@gmail.com' then
    new.is_admin := true;
    new.is_inner := true;
  end if;
  return new;
end $$;
drop trigger if exists make_founder on public.profiles;
create trigger make_founder before insert on public.profiles for each row execute function public.make_founder();

-- if the account was already created before this ran
update public.profiles set is_admin = true, is_inner = true where lower(email) = 'ml364412435@gmail.com';

select 'מוכן: הכתובת אושרה, והחשבון יהיה של הנהלת בית המדרש' as status;
