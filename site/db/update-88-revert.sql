-- undo update-88: no size caps, no write-rate caps, uploads and search as in update-13 / update-81, joined_at editable, the pool open to visitors
alter table public.posts drop constraint if exists cap_posts_size;
alter table public.threads drop constraint if exists cap_threads_size;
alter table public.profiles drop constraint if exists cap_profiles_size;
alter table public.applications drop constraint if exists cap_applications_photo;
alter table public.app_recommenders drop constraint if exists cap_app_recommenders_size;
alter table public.spaces drop constraint if exists cap_spaces_size;
alter table public.events drop constraint if exists cap_events_size;
alter table public.chavruta drop constraint if exists cap_chavruta_size;
alter table public.contacts drop constraint if exists cap_contacts_size;
alter table public.reads drop constraint if exists cap_reads_key;

drop trigger if exists write_rate on public.posts;
drop trigger if exists write_rate on public.threads;
drop trigger if exists write_rate on public.spaces;
drop trigger if exists write_rate on public.events;
drop trigger if exists write_rate on public.contacts;
drop trigger if exists write_rate on public.reports;
drop trigger if exists write_rate on public.chavruta;
drop function if exists public.write_rate();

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

create or replace function public.search_posts(q text, before timestamptz default null, lim int default 50) returns setof public.posts
language sql stable security invoker as $$
  with words as (
    select n, w from unnest(regexp_split_to_array(btrim(coalesce(q, '')), '\s+')) with ordinality as x(w, n) where length(w) >= 2
  ),
  -- each word as written, and the same word with one, two or three joining letters taken off its front
  forms as (
    select n, w f from words
    union
    select n, substr(w, k + 1) from words, generate_series(1, 3) k
    where length(w) - k >= 3 and substr(w, 1, k) ~ '^[והבכלמש]+$'
  ),
  safe as (select n, replace(replace(replace(f, '\', '\\'), '%', '\%'), '_', '\_') f from forms)
  select p.* from public.posts p
  where exists (select 1 from words)
    -- every word of the query, in one of its forms
    and not exists (select 1 from words where not exists (select 1 from safe where safe.n = words.n and p.text ilike '%' || safe.f || '%'))
    and not coalesce(p.deleted, false)
    and (before is null or p.created_at < before)
  order by p.created_at desc, p.id desc
  limit least(greatest(coalesce(lim, 50), 1), 200)
$$;
revoke execute on function public.search_posts(text, timestamptz, int) from public, anon;
grant execute on function public.search_posts(text, timestamptz, int) to authenticated;

create or replace function public.guard_profile()
returns trigger language plpgsql set search_path = public as $$
begin
  if not public.is_admin() and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    -- removal is the management's (member_decision): a member never clears or sets it on themself
    new.removed_at := old.removed_at;
    new.removed_by := old.removed_by;
  end if;
  if (new.is_admin is distinct from old.is_admin or new.is_inner is distinct from old.is_inner or new.email is distinct from old.email)
     and not public.is_admin() and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    raise exception 'רק הנהלת בית המדרש יכולה לשנות את זה';
  end if;
  return new;
end $$;

grant execute on function public.credit_pool_left() to public, anon;

select 'עדכון 88 בוטל' as status;
