-- ============================================================================
-- לדעת · update 59: closing what the privacy review of update 57 found (משרד\ביקורת\פרטיות-נשואים.md)
--
--   0. (added after the second review, before 59 ever ran) A tag the management marks married, and a visitor not signed in:
--      the switch is refused while an unmarked member took part in a discussion carrying the tag; a visitor gets no rows, not an error.
--   1. A discussion becomes married only when it is opened. The married tag added later by its author is quietly dropped.
--      The management may still add it, and the database refuses that while anyone not marked married took part
--      (wrote, asked the AI, marked, voted or follows). A single never sees his own message disappear.
--   2. A group, forum or chat is marked married only when it is opened. Later only the management may mark it, and the
--      database refuses that while any of its members is not marked married.
--      (Chosen over keeping a single's own messages visible inside a married place: that would need an exception in every
--       rule and would still show him the place around his message.)
--   3. The rules' own checks (sees_tags, sees_thread, marks_ok) move to the schema "private", which the site's API does not
--      serve: the rules still use them, a browser can no longer call them to learn its own mark.
--   4. A new discussion carrying a married tag that its writer may not use loses the tag quietly, instead of an error
--      that tells the tag exists.
--   5. A reply (reply_to) to a married message is refused outside a married place, like a quote.
--   6. A file in the "files" bucket is read only by its uploader or by whoever reads a message that holds it, so a file of a
--      married discussion in an open forum is no longer readable through the forum's folder.
--   7. The live connection: categories and space_members leave it. Supabase sends every deleted row's key to everyone,
--      and their keys are a tag's name and a group's id. The page reads them again on the next load, and on an invitation.
--
-- Needs update 57. Undo: update-59-revert.sql (run it before update-57-revert.sql).
-- ============================================================================

-- 3. the rules' checks, out of the API's reach ------------------------------------
create schema if not exists private;
revoke all on schema private from public;
-- anon too: the rules run for a visitor who has not signed in, and must give him nothing rather than an error
grant usage on schema private to authenticated, anon;

create or replace function private.sees_tags(t text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select public.tags_open_to(t, auth.uid());
$$;
create or replace function private.sees_thread(tid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.thread_open_to(tid, auth.uid());
$$;
create or replace function private.marks_ok(married_only boolean) returns boolean
language sql stable security definer set search_path = public as $$
  select not coalesce(married_only, false) or public.married_ok(auth.uid());
$$;
revoke all on function private.sees_tags(text[]), private.sees_thread(uuid), private.marks_ok(boolean) from public;
grant execute on function private.sees_tags(text[]), private.sees_thread(uuid), private.marks_ok(boolean) to authenticated, anon;

drop policy if exists "closed tags hide threads" on public.threads;
create policy "closed tags hide threads" on public.threads as restrictive for select using (private.sees_tags(tags));
drop policy if exists "closed tags guard thread writes" on public.threads;
create policy "closed tags guard thread writes" on public.threads as restrictive for insert with check (private.sees_tags(tags));
drop policy if exists "closed tags guard thread edits" on public.threads;
create policy "closed tags guard thread edits" on public.threads as restrictive for update using (private.sees_tags(tags)) with check (private.sees_tags(tags));
drop policy if exists "closed tags hide posts" on public.posts;
create policy "closed tags hide posts" on public.posts as restrictive for select using (thread_id is null or private.sees_thread(thread_id));
drop policy if exists "closed tags guard posts" on public.posts;
create policy "closed tags guard posts" on public.posts as restrictive for insert with check (thread_id is null or private.sees_thread(thread_id));
drop policy if exists "closed tags hide notes" on public.notifications;
create policy "closed tags hide notes" on public.notifications as restrictive for select using (
  coalesce(target->>'t', '') !~ '^[0-9a-f-]{36}$' or private.sees_thread((target->>'t')::uuid));
drop policy if exists "members read tags" on public.categories;
-- one check for closed and married tags alike (tags_open_to: the management, the invited, the married); it reads tag_access as the
-- database itself, so a visitor who has not signed in gets no rows instead of an error on tag_access
create policy "members read tags" on public.categories for select using (public.is_member() and private.sees_tags(array[name]));
drop policy if exists "see own spaces" on public.spaces;
create policy "see own spaces" on public.spaces for select
  using (public.can_see_space(id) or (owner = auth.uid() and deleted_at is null and private.marks_ok(married_only)));

drop function if exists public.sees_tags(text[]);
drop function if exists public.sees_thread(uuid);
drop function if exists public.marks_ok(boolean);

-- who took part in a discussion or is in a place, and is not marked married: the management's change waits for none of them
create or replace function public.married_blocked_thread(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select m from (
      select p.author as m from posts p where p.thread_id = t and p.author is not null
      union select p.asked_by from posts p where p.thread_id = t and p.asked_by is not null
      union select r.member_id from reactions r join posts p on p.id = r.post_id where p.thread_id = t
      union select v.member_id from poll_votes v join posts p on p.id = v.post_id where p.thread_id = t
      union select f.member_id from follows f where f.thread_id = t and f.following
    ) x where not public.married_ok(x.m));
$$;
create or replace function public.married_blocked_space(s uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from space_members m where m.space_id = s and not public.married_ok(m.member_id))
      or exists (select 1 from posts p where p.space_id = s and p.author is not null and not public.married_ok(p.author));
$$;
revoke all on function public.married_blocked_thread(uuid), public.married_blocked_space(uuid) from public, anon, authenticated;

-- 1 and 4. the married tag: only on a new discussion, only by whom may use it; later only by the management -----------
create or replace function public.guard_thread_marks() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null and not public.married_ok(auth.uid()) and public.tags_married(new.tags) then
      new.tags := coalesce((select array_agg(g) from unnest(new.tags) g
                            where not exists (select 1 from categories c where c.name = g and c.married_only)), '{}');
    end if;
    return new;
  end if;
  -- a married tag that was not there before: dropped for a member, refused for the management while someone unmarked took part
  if public.tags_married(new.tags) and not public.tags_married(old.tags) then
    if auth.uid() is not null and not public.is_admin() then
      new.tags := coalesce((select array_agg(g) from unnest(new.tags) g
                            where not exists (select 1 from categories c where c.name = g and c.married_only)), '{}');
    elsif public.married_blocked_thread(new.id) then
      raise exception 'אי אפשר לסמן את הדיון לנשואים: השתתפו בו חברים שאינם מסומנים כנשואים';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists guard_thread_marks on public.threads;
create trigger guard_thread_marks before insert or update of tags on public.threads for each row execute function public.guard_thread_marks();

-- 2. a place: married only when it is opened; later only the management, and never over a member who is not married ------
create or replace function public.guard_space_marks() returns trigger
language plpgsql security definer set search_path = public as $$
declare forum spaces;
begin
  if tg_op = 'INSERT' then
    if auth.uid() is null or public.is_admin() then return new; end if;
    if new.married_only and not public.married_ok(auth.uid()) then new.married_only := false; end if;
    if new.circle is not null and new.circle <> new.id then
      select * into forum from spaces where id = new.circle;
      if found and (forum.owner is distinct from new.owner or forum.circle is distinct from forum.id) then new.circle := null;
      elsif found and forum.married_only and public.married_ok(auth.uid()) then new.married_only := true;
      end if;
    end if;
    return new;
  end if;
  if auth.uid() is not null and not public.is_admin() then
    new.circle := old.circle;
    new.married_only := old.married_only;   -- the mark is set when the place is opened, and only the management changes it later
    return new;
  end if;
  if new.married_only and not old.married_only and public.married_blocked_space(new.id) then
    raise exception 'אי אפשר לסמן את המקום לנשואים: יש בו חברים שאינם מסומנים כנשואים';
  end if;
  return new;
end $$;

-- 2b. a tag that becomes married (the management's switch on the tags screen, or a new tag named like one already in use):
--     refused while anyone not marked married took part in a discussion that carries it
create or replace function public.guard_tag_marks() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.married_only
     and (case when tg_op = 'INSERT' then not exists (select 1 from categories c where c.name = new.name) else not old.married_only end)
     and exists (select 1 from threads t where new.name = any(t.tags) and public.married_blocked_thread(t.id)) then
    raise exception 'אי אפשר לסמן את התגית לנשואים: בדיונים שמסומנים בה השתתפו חברים שאינם מסומנים כנשואים';
  end if;
  return new;
end $$;
drop trigger if exists guard_tag_marks on public.categories;
create trigger guard_tag_marks before insert or update of married_only on public.categories for each row execute function public.guard_tag_marks();

-- 5. a reply to a married message, like a quote, stays in a married place ------------------------------------------
create or replace function public.guard_married_copy() returns trigger
language plpgsql security definer set search_path = public as $$
declare src boolean := false;
begin
  if new.reply_to is not null then
    src := exists (select 1 from posts q where q.id = new.reply_to and public.married_place(q.space_id, q.thread_id));
  end if;
  if not src and new.quote is not null then
    if coalesce(new.quote->>'p', '') ~ '^[0-9a-f-]{36}$' then
      src := exists (select 1 from posts q where q.id = (new.quote->>'p')::uuid and public.married_place(q.space_id, q.thread_id));
    end if;
    if not src and coalesce(new.quote->>'t', '') ~ '^[0-9a-f-]{36}$' then
      src := exists (select 1 from threads th where th.id = (new.quote->>'t')::uuid and public.married_place(th.space_id, th.id));
    end if;
  end if;
  if not src and new.forwarded is not null and coalesce(new.forwarded->>'space', '') ~ '^[0-9a-f-]{36}$' then
    src := exists (select 1 from spaces sp where sp.id = (new.forwarded->>'space')::uuid and sp.married_only);
  end if;
  if src and not public.married_place(new.space_id, new.thread_id) then
    raise exception 'אי אפשר להעביר את התוכן הזה למקום הזה';
  end if;
  return new;
end $$;
drop trigger if exists guard_married_copy on public.posts;
create trigger guard_married_copy before insert or update of quote, forwarded, reply_to, space_id, thread_id on public.posts for each row execute function public.guard_married_copy();

-- 6. a file is read by its uploader, or by whoever reads a message that holds it ---------------------------------
create index if not exists posts_files_paths on public.posts using gin (files jsonb_path_ops);
create or replace function public.can_read_file(bucket text, path text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare parts text[] := string_to_array(path, '/');
begin
  if bucket = 'files' then
    if not (parts[1] = 'spaces' and parts[2] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
            and public.can_see_space(parts[2]::uuid)) then
      return false;
    end if;
    if parts[3] = auth.uid()::text then return true; end if;
    return exists (select 1 from posts p
      where p.space_id = parts[2]::uuid and p.files @> jsonb_build_array(jsonb_build_object('path', path))
        and p.hidden_at is null and (p.thread_id is null or (not public.thread_hidden(p.thread_id) and public.thread_open_to(p.thread_id, auth.uid()))));
  elsif bucket = 'photos' then
    return parts[1] in ('people', 'join') and public.is_member();
  end if;
  return false;
end $$;
grant execute on function public.can_read_file(text, text) to anon, authenticated;

-- 7. the live connection ---------------------------------------------------------------------------------------
do $$ begin
  if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'categories') then
    alter publication supabase_realtime drop table public.categories;
  end if;
  if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'space_members') then
    alter publication supabase_realtime drop table public.space_members;
  end if;
end $$;

select 'update 59 installed' as status;
