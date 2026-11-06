-- ============================================================================
-- לדעת · update 13: the low-severity security findings (משרד\סיכומים\אבטחה.md, L6–L11), on Moshe's
-- instruction "תטפל בממצאים הקלים באבטחה"
--   L6  recommenders: only the visitor sending a fresh application (or the management) names them
--   L7  posts: a member cannot flip a post's author, by_ai or asked_by
--   L8  names: no two members with the same name, and no name that poses as the management or the AI
--   L9  NetFree account: its old (once public) password is replaced by a random one, its sessions removed
--   L10 the two PayPal SANDBOX test purchases are removed and Moshe's balance goes down by their 1500 credits
--   L11 join photos: at most 30 an hour; photo_url only "photos:..." or "data:image/..."; credit_pool_left for members only
-- Whatever is deleted or replaced is kept first in schema ladaat_backup (not reachable from the site).
-- Triggers are security invoker on purpose: under security definer, current_user is the owner and the guards never fire.
-- Undo: update-13-revert.sql
-- ============================================================================

create schema if not exists ladaat_backup;
revoke all on schema ladaat_backup from public, anon, authenticated;

-- L6 ------------------------------------------------------------------------
create or replace function public.app_is_fresh(app uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from applications a where a.id = app and a.status = 'pending' and a.created_at > now() - interval '15 minutes');
$$;
revoke all on function public.app_is_fresh(uuid) from public;
grant execute on function public.app_is_fresh(uuid) to anon, authenticated;

drop policy if exists "applicant names recommenders" on public.app_recommenders;
create policy "applicant names recommenders" on public.app_recommenders for insert
  with check (status = 'pending' and (public.is_admin() or (auth.uid() is null and public.app_is_fresh(app_id))));

-- L7 ------------------------------------------------------------------------
create or replace function public.guard_post() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  if (new.author is distinct from old.author or new.by_ai is distinct from old.by_ai or new.asked_by is distinct from old.asked_by)
     and not public.is_admin() and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    raise exception 'אי אפשר לשנות את כותב ההודעה';
  end if;
  return new;
end $$;
drop trigger if exists guard_post on public.posts;
create trigger guard_post before update on public.posts for each row execute function public.guard_post();

-- L8 ------------------------------------------------------------------------
create or replace function public.guard_profile_name() returns trigger
language plpgsql security invoker set search_path = public as $$
declare n text := lower(btrim(regexp_replace(coalesce(new.name, ''), '\s+', ' ', 'g')));
begin
  if new.name is distinct from old.name and not public.is_admin() and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    if n = '' then raise exception 'צריך שם'; end if;
    if n like '%הנהל%' or n in ('מנהל', 'מנהל האתר', 'מערכת', 'לדעת', 'ai', 'בינה מלאכותית') then
      raise exception 'השם הזה שמור להנהלה';
    end if;
    if exists (select 1 from profiles p where p.id <> new.id and lower(btrim(regexp_replace(p.name, '\s+', ' ', 'g'))) = n) then
      raise exception 'כבר יש חבר בשם הזה';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists guard_profile_name on public.profiles;
create trigger guard_profile_name before update on public.profiles for each row execute function public.guard_profile_name();

-- L9 ------------------------------------------------------------------------
create table if not exists ladaat_backup.netfree_password as
  select id, encrypted_password from auth.users where email = 'netfree@ladaat.invalid';
update auth.users set encrypted_password = extensions.crypt(gen_random_uuid()::text || gen_random_uuid()::text, extensions.gen_salt('bf'))
  where email = 'netfree@ladaat.invalid';
delete from auth.refresh_tokens where user_id = (select id::text from auth.users where email = 'netfree@ladaat.invalid');
delete from auth.sessions where user_id = (select id from auth.users where email = 'netfree@ladaat.invalid');

-- L10 -----------------------------------------------------------------------
create table if not exists ladaat_backup.sandbox_purchases as
  select * from public.purchases where provider_ref in ('paypal-8JV00461HL8726949', 'paypal-0U88061751220501Y');
update public.credit_balances b set balance = greatest(b.balance - x.c, 0)
  from (select member_id, sum(credits) c from public.purchases
        where provider_ref in ('paypal-8JV00461HL8726949', 'paypal-0U88061751220501Y') group by member_id) x
  where b.member_id = x.member_id;
delete from public.purchases where provider_ref in ('paypal-8JV00461HL8726949', 'paypal-0U88061751220501Y');

-- L11 -----------------------------------------------------------------------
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
        or (array_length(parts, 1) = 2 and parts[1] = 'join'
            -- visitors' join photos: at most 30 an hour for the whole site
            and (select count(*) from storage.objects o
                 where o.bucket_id = 'photos' and o.name like 'join/%' and o.created_at > now() - interval '1 hour') < 30);
  end if;
  return false;
end $$;

alter table public.profiles drop constraint if exists profiles_photo_url_ours;
alter table public.profiles add constraint profiles_photo_url_ours
  check (photo_url is null or photo_url = '' or photo_url like 'photos:%' or photo_url like 'data:image/%');
alter table public.applications drop constraint if exists applications_photo_url_ours;
alter table public.applications add constraint applications_photo_url_ours
  check (photo_url is null or photo_url = '' or photo_url like 'photos:%' or photo_url like 'data:image/%');

revoke execute on function public.credit_pool_left() from anon;
