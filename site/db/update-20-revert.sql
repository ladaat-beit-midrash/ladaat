-- undoes update-20.sql: brings back the NetFree test account (still banned) from ladaat_backup
insert into auth.users select * from ladaat_backup.netfree_user on conflict do nothing;
insert into public.profiles select * from ladaat_backup.netfree_profile on conflict do nothing;
