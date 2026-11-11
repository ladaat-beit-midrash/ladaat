-- update-88: nobody can knock the site down with one cheap request (security audit, 11.11.2026)
--  1. size caps: one member could save a post or a profile of millions of letters, and every visitor would download it on each load
--     (tested on staging: a 3,000,000-letter bio and post were accepted). The caps are far above anything written so far
--     (longest post 6,802 letters). NOT VALID: rows already saved are not rechecked, only new writes and edits.
--  2. write-rate caps per member: posts, threads, places, meetings, contacts, reports, chavruta requests. The management,
--     the AI and the mail bridge (no signed-in member) are not limited. The busiest member so far: 3 posts a minute, 12 an hour.
--  3. uploads: at most 40 files an hour and 150 a day per member (20MB each was unlimited in number).
--  4. search: the query is cut to 200 letters and 8 words (a very long query made every post be compared with every word).
--  5. joined_at stays as the management set it (a member could backdate their own seniority).
--  6. credit_pool_left: members only (visitors could read the pool).
-- undo: update-88-revert.sql

-- 1. size caps ------------------------------------------------------------------------------------------------
alter table public.posts drop constraint if exists cap_posts_size;
alter table public.posts add constraint cap_posts_size check (
  char_length(coalesce(text, '')) <= 50000
  and coalesce(length(files::text), 0) + coalesce(length(sources::text), 0) + coalesce(length(poll::text), 0)
      + coalesce(length(quote::text), 0) + coalesce(length(forwarded::text), 0) <= 60000
  and coalesce(cardinality(mentions), 0) <= 100) not valid;

alter table public.threads drop constraint if exists cap_threads_size;
alter table public.threads add constraint cap_threads_size check (
  char_length(coalesce(title, '')) <= 300 and char_length(coalesce(abstract, '')) <= 6000
  and coalesce(cardinality(tags), 0) <= 30) not valid;

alter table public.profiles drop constraint if exists cap_profiles_size;
alter table public.profiles add constraint cap_profiles_size check (
  char_length(coalesce(name, '')) <= 80 and char_length(coalesce(title, '')) <= 200
  and char_length(coalesce(bio, '')) <= 10000 and char_length(coalesce(background, '')) <= 10000
  and coalesce(length(prefs::text), 0) <= 30000 and char_length(coalesce(photo_url, '')) <= 700000) not valid;

alter table public.applications drop constraint if exists cap_applications_photo;
alter table public.applications add constraint cap_applications_photo check (char_length(coalesce(photo_url, '')) <= 700000) not valid;

alter table public.app_recommenders drop constraint if exists cap_app_recommenders_size;
alter table public.app_recommenders add constraint cap_app_recommenders_size check (
  char_length(coalesce(strengths, '')) + char_length(coalesce(weaknesses, '')) + char_length(coalesce(fit, '')) + char_length(coalesce(note, '')) <= 20000) not valid;

alter table public.spaces drop constraint if exists cap_spaces_size;
alter table public.spaces add constraint cap_spaces_size check (char_length(coalesce(name, '')) <= 200 and char_length(coalesce(slug, '')) <= 200) not valid;

alter table public.events drop constraint if exists cap_events_size;
alter table public.events add constraint cap_events_size check (
  char_length(coalesce(title, '')) <= 300 and char_length(coalesce(place, '')) <= 300
  and char_length(coalesce(description, '')) <= 6000 and coalesce(cardinality(invited), 0) <= 1000) not valid;

alter table public.chavruta drop constraint if exists cap_chavruta_size;
alter table public.chavruta add constraint cap_chavruta_size check (
  char_length(coalesce(topic, '')) + char_length(coalesce(when_text, '')) + char_length(coalesce(mode, ''))
  + char_length(coalesce(style, '')) + char_length(coalesce(note, '')) <= 6000) not valid;

alter table public.contacts drop constraint if exists cap_contacts_size;
alter table public.contacts add constraint cap_contacts_size check (char_length(coalesce(subject, '')) <= 300 and char_length(coalesce(text, '')) <= 10000) not valid;

alter table public.reads drop constraint if exists cap_reads_key;
alter table public.reads add constraint cap_reads_key check (char_length(key) <= 200) not valid;

-- 2. write-rate caps --------------------------------------------------------------------------------------------
-- tg_argv: the column naming the writer, the most per minute, the most per hour
create or replace function public.write_rate() returns trigger
language plpgsql security definer set search_path = public as $$
declare who uuid := auth.uid(); n_min int; n_hour int;
begin
  if who is null or public.is_admin() then return new; end if;   -- the AI, the mail bridge and the management write freely
  execute format('select count(*) filter (where created_at > now() - interval ''1 minute''), count(*) from %I.%I where %I = $1 and created_at > now() - interval ''1 hour''',
                 tg_table_schema, tg_table_name, tg_argv[0])
    into n_min, n_hour using who;
  if n_min >= tg_argv[1]::int or n_hour >= tg_argv[2]::int then
    raise exception 'נכתבו כאן הרבה דברים בזמן קצר. אפשר להמשיך בעוד כמה דקות.' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.write_rate() from public, anon, authenticated;

drop trigger if exists write_rate on public.posts;
create trigger write_rate before insert on public.posts for each row execute function public.write_rate('author', '20', '300');
drop trigger if exists write_rate on public.threads;
create trigger write_rate before insert on public.threads for each row execute function public.write_rate('author', '6', '40');
drop trigger if exists write_rate on public.spaces;
create trigger write_rate before insert on public.spaces for each row execute function public.write_rate('owner', '10', '40');
drop trigger if exists write_rate on public.events;
create trigger write_rate before insert on public.events for each row execute function public.write_rate('created_by', '5', '20');
drop trigger if exists write_rate on public.contacts;
create trigger write_rate before insert on public.contacts for each row execute function public.write_rate('created_by', '5', '20');
drop trigger if exists write_rate on public.reports;
create trigger write_rate before insert on public.reports for each row execute function public.write_rate('member_id', '10', '60');
drop trigger if exists write_rate on public.chavruta;
create trigger write_rate before insert on public.chavruta for each row execute function public.write_rate('created_by', '5', '20');

-- 3. uploads: a cap per member ----------------------------------------------------------------------------------
create or replace function public.can_add_file(bucket text, path text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare parts text[] := string_to_array(path, '/');
begin
  if bucket = 'files' then
    return array_length(parts, 1) = 4 and parts[1] = 'spaces'
      and parts[2] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      and parts[3] = auth.uid()::text and public.can_see_space(parts[2]::uuid)
      -- at most 40 files an hour and 150 a day for one member (the management is not limited)
      and (public.is_admin() or (
        (select count(*) from storage.objects o where o.owner_id = auth.uid()::text and o.created_at > now() - interval '1 hour') < 40
        and (select count(*) from storage.objects o where o.owner_id = auth.uid()::text and o.created_at > now() - interval '1 day') < 150));
  elsif bucket = 'photos' then
    return (array_length(parts, 1) = 3 and parts[1] = 'people' and parts[2] = auth.uid()::text and public.is_member())
        or (array_length(parts, 1) = 2 and parts[1] = 'join'
            -- visitors' join photos: at most 30 an hour for the whole site
            and (select count(*) from storage.objects o
                 where o.bucket_id = 'photos' and o.name like 'join/%' and o.created_at > now() - interval '1 hour') < 30);
  end if;
  return false;
end $$;

-- 4. search: a bounded query --------------------------------------------------------------------------------------
create or replace function public.search_posts(q text, before timestamptz default null, lim int default 50) returns setof public.posts
language sql stable security invoker as $$
  with words as (
    select n, w from unnest(regexp_split_to_array(btrim(left(coalesce(q, ''), 200)), '\s+')) with ordinality as x(w, n) where length(w) >= 2 and n <= 8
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

-- 5. joined_at is the management's --------------------------------------------------------------------------------
create or replace function public.guard_profile()
returns trigger language plpgsql set search_path = public as $$
begin
  if not public.is_admin() and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    -- removal is the management's (member_decision): a member never clears or sets it on themself
    new.removed_at := old.removed_at;
    new.removed_by := old.removed_by;
    new.joined_at := old.joined_at;     -- seniority is not the member's to change
  end if;
  if (new.is_admin is distinct from old.is_admin or new.is_inner is distinct from old.is_inner or new.email is distinct from old.email)
     and not public.is_admin() and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    raise exception 'רק הנהלת בית המדרש יכולה לשנות את זה';
  end if;
  return new;
end $$;

-- 6. the pool: members only (update-13 revoked anon, but the default grant to everyone stayed) ------------------------
revoke execute on function public.credit_pool_left() from public, anon;
grant execute on function public.credit_pool_left() to authenticated;

select 'עדכון 88 הותקן' as status;
