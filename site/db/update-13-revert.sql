-- undoes update-13.sql. The NetFree account's old sessions cannot come back (it is banned anyway).

-- L6
drop policy if exists "applicant names recommenders" on public.app_recommenders;
create policy "applicant names recommenders" on public.app_recommenders for insert with check (status = 'pending');
drop function if exists public.app_is_fresh(uuid);

-- L7, L8
drop trigger if exists guard_post on public.posts;
drop function if exists public.guard_post();
drop trigger if exists guard_profile_name on public.profiles;
drop function if exists public.guard_profile_name();

-- L9
update auth.users u set encrypted_password = b.encrypted_password from ladaat_backup.netfree_password b where u.id = b.id;

-- L10
insert into public.purchases select * from ladaat_backup.sandbox_purchases on conflict do nothing;
update public.credit_balances b set balance = b.balance + x.c
  from (select member_id, sum(credits) c from ladaat_backup.sandbox_purchases group by member_id) x
  where b.member_id = x.member_id;

-- L11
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
alter table public.profiles drop constraint if exists profiles_photo_url_ours;
alter table public.applications drop constraint if exists applications_photo_url_ours;
grant execute on function public.credit_pool_left() to anon;

-- the backup tables stay, in case they are needed again; to remove them: drop schema ladaat_backup cascade;
