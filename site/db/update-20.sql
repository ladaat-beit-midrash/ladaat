-- ============================================================================
-- לדעת · update 20 (ALREADY RUN, 2026-10-28): the NetFree test account ("בודק נטפרי") is removed from the members,
--   on Moshe's instruction "תסיר את בודק נטפרי מהחברות שלו". It had no posts and no space memberships, and was banned.
-- Its profile and login are kept first in schema ladaat_backup (not reachable from the site).
-- Undo: update-20-revert.sql
-- ============================================================================
create schema if not exists ladaat_backup;
create table if not exists ladaat_backup.netfree_profile as
  select p.* from public.profiles p join auth.users u on u.id = p.id where u.email = 'netfree@ladaat.invalid';
create table if not exists ladaat_backup.netfree_user as
  select * from auth.users where email = 'netfree@ladaat.invalid';

delete from public.profiles where id = (select id from auth.users where email = 'netfree@ladaat.invalid');
delete from auth.users where email = 'netfree@ladaat.invalid';

select (select count(*) from auth.users where email = 'netfree@ladaat.invalid') as users_left,
       (select count(*) from ladaat_backup.netfree_profile) as profile_backed_up;
