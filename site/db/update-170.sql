-- update-170 (bug flag, 18.11.2026): the "דיווח על תקלה" flag that every member has.
--   1. a private bucket "bugshots" for the screenshot sent with a report: <member>/<random>.jpg.
--      A member may add one in their own folder (at most 60 an hour, against a runaway loop); only the management can read or remove them.
--      Nobody can replace a file. The report itself (contacts, type 'bug') keeps only the path.
--   2. a bug report is not counted by the contacts write limit (Moshe cancelled the limit for the flag); other contacts keep it.
-- It can be run again safely.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('bugshots', 'bugshots', false, 3145728, array['image/jpeg'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- the check lives in a security definer function: a policy on storage.objects that reads storage.objects itself would recurse
create or replace function public.can_add_bugshot(path text) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  return path ~ ('^' || auth.uid()::text || '/[0-9a-f-]{36}\.jpg$') and public.is_member()
    and (select count(*) from storage.objects o
         where o.bucket_id = 'bugshots' and o.owner_id = auth.uid()::text and o.created_at > now() - interval '1 hour') < 60;
end $$;
revoke execute on function public.can_add_bugshot(text) from public, anon;
grant execute on function public.can_add_bugshot(text) to authenticated;

drop policy if exists "ladaat add bugshot" on storage.objects;
create policy "ladaat add bugshot" on storage.objects for insert to authenticated
  with check (bucket_id = 'bugshots' and public.can_add_bugshot(name));

drop policy if exists "ladaat read bugshot" on storage.objects;
create policy "ladaat read bugshot" on storage.objects for select to authenticated
  using (bucket_id = 'bugshots' and (select public.is_admin()));

drop policy if exists "ladaat remove bugshot" on storage.objects;
create policy "ladaat remove bugshot" on storage.objects for delete to authenticated
  using (bucket_id = 'bugshots' and (select public.is_admin()));

drop trigger if exists write_rate on public.contacts;
create trigger write_rate before insert on public.contacts for each row when (new.type <> 'bug')
  execute function public.write_rate('created_by', '5', '20');

select 'update 170 installed' as status;
