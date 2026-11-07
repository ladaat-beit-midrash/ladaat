-- ============================================================================
-- לדעת · undo of update 59: back to update 57 as it was
--   The married mark may again be added to an existing discussion or group, the rules' checks return to public,
--   files are again read by space only, and categories and space_members return to the live connection.
--   Run it before update-57-revert.sql.
-- ============================================================================

create or replace function public.sees_tags(t text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select public.tags_open_to(t, auth.uid());
$$;

create or replace function public.sees_thread(tid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.thread_open_to(tid, auth.uid());
$$;

create or replace function public.marks_ok(married_only boolean) returns boolean
language sql stable security definer set search_path = public as $$
  select not coalesce(married_only, false) or public.married_ok(auth.uid());
$$;
revoke all on function public.sees_tags(text[]), public.sees_thread(uuid), public.marks_ok(boolean) from public, anon;
grant execute on function public.sees_tags(text[]), public.sees_thread(uuid), public.marks_ok(boolean) to authenticated;

drop policy if exists "closed tags hide threads" on public.threads;
create policy "closed tags hide threads" on public.threads as restrictive for select using (public.sees_tags(tags));
drop policy if exists "closed tags guard thread writes" on public.threads;
create policy "closed tags guard thread writes" on public.threads as restrictive for insert with check (public.sees_tags(tags));
drop policy if exists "closed tags guard thread edits" on public.threads;
create policy "closed tags guard thread edits" on public.threads as restrictive for update using (public.sees_tags(tags)) with check (public.sees_tags(tags));
drop policy if exists "closed tags hide posts" on public.posts;
create policy "closed tags hide posts" on public.posts as restrictive for select using (thread_id is null or public.sees_thread(thread_id));
drop policy if exists "closed tags guard posts" on public.posts;
create policy "closed tags guard posts" on public.posts as restrictive for insert with check (thread_id is null or public.sees_thread(thread_id));
drop policy if exists "closed tags hide notes" on public.notifications;
create policy "closed tags hide notes" on public.notifications as restrictive for select using (
  coalesce(target->>'t', '') !~ '^[0-9a-f-]{36}$' or public.sees_thread((target->>'t')::uuid));
drop policy if exists "members read tags" on public.categories;
create policy "members read tags" on public.categories for select using (
  public.is_member()
  and (not restricted or public.is_admin()
       or exists (select 1 from public.tag_access a where a.tag = categories.name and a.member_id = auth.uid()))
  and (not married_only or public.sees_tags(array[name])));
drop policy if exists "see own spaces" on public.spaces;
create policy "see own spaces" on public.spaces for select
  using (public.can_see_space(id) or (owner = auth.uid() and deleted_at is null and public.marks_ok(married_only)));

drop trigger if exists guard_thread_marks on public.threads;
drop function if exists public.guard_thread_marks();
drop trigger if exists guard_tag_marks on public.categories;
drop function if exists public.guard_tag_marks();

create or replace function public.guard_space_marks() returns trigger
language plpgsql security definer set search_path = public as $$
declare forum spaces;
begin
  if auth.uid() is null or public.is_admin() then return new; end if;
  if tg_op = 'INSERT' then
    if new.married_only and not public.married_ok(auth.uid()) then new.married_only := false; end if;
    if new.circle is not null and new.circle <> new.id then
      select * into forum from spaces where id = new.circle;
      if found and (forum.owner is distinct from new.owner or forum.circle is distinct from forum.id) then new.circle := null;
      elsif found and forum.married_only and public.married_ok(auth.uid()) then new.married_only := true;
      end if;
    end if;
    return new;
  end if;
  new.circle := old.circle;
  if new.married_only and not old.married_only and not (public.married_ok(auth.uid()) and old.owner = auth.uid()) then new.married_only := false; end if;
  if old.married_only and not new.married_only then new.married_only := true; end if;
  return new;
end $$;

create or replace function public.guard_married_copy() returns trigger
language plpgsql security definer set search_path = public as $$
declare src boolean := false;
begin
  if new.quote is not null then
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
create trigger guard_married_copy before insert or update of quote, forwarded, space_id, thread_id on public.posts for each row execute function public.guard_married_copy();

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
grant execute on function public.can_read_file(text, text) to anon, authenticated;
drop index if exists public.posts_files_paths;

drop function if exists public.married_blocked_thread(uuid);
drop function if exists public.married_blocked_space(uuid);
drop function if exists private.sees_tags(text[]);
drop function if exists private.sees_thread(uuid);
drop function if exists private.marks_ok(boolean);
drop schema if exists private;

do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'categories') then
    alter publication supabase_realtime add table public.categories;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'space_members') then
    alter publication supabase_realtime add table public.space_members;
  end if;
end $$;

select 'update 59 undone' as status;
