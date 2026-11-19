-- update-211 (החוברות החודשיות, משה 19.11.2026): the monthly printed booklet, for members only.
--   1. table booklets: one row a Hebrew month (id '5787-02' = year-month), with the month's name, a short line, the file's path in the
--      bucket, the number of pages and whether it is still a trial (״מודל ניסיון״). Members read it; only the management writes.
--   2. a private bucket "booklets" (PDF, up to 20 MB): members read through a signed link (never a public address); only the management
--      adds, replaces or removes a file. The booklet is built and uploaded from Moshe's computer (site\tools\booklet).
-- It can be run again safely.
create table if not exists public.booklets (
  id text primary key check (id ~ '^[0-9]{4}-[0-9]{2}$'),
  month_name text not null,
  line text not null default '',
  path text not null,
  pages int,
  trial boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.booklets enable row level security;
revoke all on public.booklets from anon;
grant select on public.booklets to authenticated;
grant insert, update, delete on public.booklets to authenticated;

drop policy if exists "members read booklets" on public.booklets;
create policy "members read booklets" on public.booklets for select to authenticated using ((select public.is_member()));
drop policy if exists "management writes booklets" on public.booklets;
create policy "management writes booklets" on public.booklets for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('booklets', 'booklets', false, 20971520, array['application/pdf'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "ladaat read booklet" on storage.objects;
create policy "ladaat read booklet" on storage.objects for select to authenticated
  using (bucket_id = 'booklets' and (select public.is_member()));
drop policy if exists "ladaat add booklet" on storage.objects;
create policy "ladaat add booklet" on storage.objects for insert to authenticated
  with check (bucket_id = 'booklets' and (select public.is_admin()));
drop policy if exists "ladaat change booklet" on storage.objects;
create policy "ladaat change booklet" on storage.objects for update to authenticated
  using (bucket_id = 'booklets' and (select public.is_admin()));
drop policy if exists "ladaat remove booklet" on storage.objects;
create policy "ladaat remove booklet" on storage.objects for delete to authenticated
  using (bucket_id = 'booklets' and (select public.is_admin()));

select 'update 211 installed' as status;
