-- undoes update-211: the booklets table and its policies, and the bucket's policies. The bucket and its files stay (a bucket that holds
-- files cannot be dropped by SQL); with no read policy, nobody but the service can read them.
drop policy if exists "ladaat read booklet" on storage.objects;
drop policy if exists "ladaat add booklet" on storage.objects;
drop policy if exists "ladaat change booklet" on storage.objects;
drop policy if exists "ladaat remove booklet" on storage.objects;
drop table if exists public.booklets;
select 'update 211 reverted' as status;
