-- ============================================================================
-- לדעת · update 4: files and photos are kept in Supabase Storage
-- Until now an attached file was written inside the post itself, which is heavy.
-- From now on the file goes to a storage "bucket", and the post keeps only its
-- address. The same rules as the forums apply to the files:
--   • files/spaces/<space id>/<uploader id>/<file>: a file in a forum or chat is
--     readable only by those who may see that space (a private forum: its
--     participants only; the management has no access here, as with the posts);
--   • photos/people/<member id>/<file>: profile photos, seen by members only;
--   • photos/join/<file>: the photo in a join application. Anyone may add one
--     (the applicant has no account yet), only members can see it.
-- Nobody can replace a file; a member may delete only what they uploaded.
-- It can be run again safely.
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('files',  'files',  false, 20971520, array['image/*', 'application/pdf', 'audio/*']),
  ('photos', 'photos', false, 2097152,  array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.can_read_file(bucket text, path text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare parts text[] := string_to_array(path, '/');
begin
  if bucket = 'files' then
    return parts[1] = 'spaces' and parts[2] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      and public.can_see_space(parts[2]::uuid);
  elsif bucket = 'photos' then
    return parts[1] in ('people', 'join') and public.is_member();
  end if;
  return false;
end $$;

create or replace function public.can_add_file(bucket text, path text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare parts text[] := string_to_array(path, '/');
begin
  if bucket = 'files' then
    return array_length(parts, 1) = 4 and parts[1] = 'spaces'
      and parts[2] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      and parts[3] = auth.uid()::text and public.can_see_space(parts[2]::uuid);
  elsif bucket = 'photos' then
    return (array_length(parts, 1) = 3 and parts[1] = 'people' and parts[2] = auth.uid()::text and public.is_member())
        or (array_length(parts, 1) = 2 and parts[1] = 'join');
  end if;
  return false;
end $$;
grant execute on function public.can_read_file(text, text) to anon, authenticated;
grant execute on function public.can_add_file(text, text) to anon, authenticated;

drop policy if exists "ladaat read files" on storage.objects;
create policy "ladaat read files" on storage.objects for select to anon, authenticated
  using (bucket_id in ('files', 'photos') and public.can_read_file(bucket_id, name));

drop policy if exists "ladaat add files" on storage.objects;
create policy "ladaat add files" on storage.objects for insert to anon, authenticated
  with check (bucket_id in ('files', 'photos') and public.can_add_file(bucket_id, name));

drop policy if exists "ladaat remove own files" on storage.objects;
create policy "ladaat remove own files" on storage.objects for delete to authenticated
  using (bucket_id in ('files', 'photos') and owner_id = auth.uid()::text);

select id, public, file_size_limit, allowed_mime_types from storage.buckets where id in ('files', 'photos');
