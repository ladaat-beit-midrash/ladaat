-- ============================================================================
-- לדעת · update 33: a tag only invited members may see ("תגית סגורה")
--   categories.restricted marks such a tag; tag_access lists the members the management invited to it.
--   The database, not only the page, enforces it:
--     • the tag itself is not listed for a member who was not invited;
--     • a discussion carrying a closed tag, and every post in it, is invisible to everyone but the invited and the management;
--     • an uninvited member cannot put a closed tag on a discussion or write in one;
--     • a notification about such a discussion is hidden from the uninvited, and no email is sent to them (note_visible_to).
--   "רקחות וטבחות" (the nickname of the section on general wisdom) is made a closed tag. If a tag with exactly that name
--   does not exist yet it is added; nothing is renamed, so no discussion loses its tag.
-- Needs update 24 (note_hidden, note_visible_to). Undo: update-33-revert.sql
-- ============================================================================

alter table public.categories add column if not exists restricted boolean not null default false;

create table if not exists public.tag_access (
  tag        text not null references public.categories(name) on update cascade on delete cascade,
  member_id  uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (tag, member_id)
);
alter table public.tag_access enable row level security;
revoke all on public.tag_access from anon;
grant select, insert, delete on public.tag_access to authenticated;
drop policy if exists "see own invitations to tags" on public.tag_access;
create policy "see own invitations to tags" on public.tag_access for select using (public.is_admin() or member_id = auth.uid());
drop policy if exists "management invites to tags" on public.tag_access;
create policy "management invites to tags" on public.tag_access for insert with check (public.is_admin());
drop policy if exists "management removes invitations to tags" on public.tag_access;
create policy "management removes invitations to tags" on public.tag_access for delete using (public.is_admin());

-- may member m (the caller when null) read or use a discussion with these tags? yes unless one of them is closed and m is not invited
create or replace function public.tags_open_to(t text[], m uuid default null) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select p.is_admin from profiles p where p.id = coalesce(m, auth.uid())), false)
    or not exists (
      select 1 from categories c
      where c.restricted and c.name = any(coalesce(t, '{}'::text[]))
        and not exists (select 1 from tag_access a where a.tag = c.name and a.member_id = coalesce(m, auth.uid())));
$$;
create or replace function public.thread_open_to(tid uuid, m uuid default null) returns boolean
language sql stable security definer set search_path = public as $$
  select public.tags_open_to((select th.tags from threads th where th.id = tid), m);
$$;
revoke all on function public.tags_open_to(text[], uuid), public.thread_open_to(uuid, uuid) from public, anon;
grant execute on function public.tags_open_to(text[], uuid), public.thread_open_to(uuid, uuid) to authenticated;

-- the list of tags: a closed one is shown only to the invited and the management
drop policy if exists "members read tags" on public.categories;
create policy "members read tags" on public.categories for select using (
  public.is_member() and (not restricted or public.is_admin()
    or exists (select 1 from public.tag_access a where a.tag = categories.name and a.member_id = auth.uid())));

-- restrictive: added on top of every other rule
drop policy if exists "closed tags hide threads" on public.threads;
create policy "closed tags hide threads" on public.threads as restrictive for select using (public.tags_open_to(tags));
drop policy if exists "closed tags guard thread writes" on public.threads;
create policy "closed tags guard thread writes" on public.threads as restrictive for insert with check (public.tags_open_to(tags));
drop policy if exists "closed tags guard thread edits" on public.threads;
create policy "closed tags guard thread edits" on public.threads as restrictive for update using (public.tags_open_to(tags)) with check (public.tags_open_to(tags));
drop policy if exists "closed tags hide posts" on public.posts;
create policy "closed tags hide posts" on public.posts as restrictive for select using (thread_id is null or public.thread_open_to(thread_id));
drop policy if exists "closed tags guard posts" on public.posts;
create policy "closed tags guard posts" on public.posts as restrictive for insert with check (thread_id is null or public.thread_open_to(thread_id));
drop policy if exists "closed tags hide notes" on public.notifications;
create policy "closed tags hide notes" on public.notifications as restrictive for select using (
  coalesce(target->>'t', '') !~ '^[0-9a-f-]{36}$' or public.thread_open_to((target->>'t')::uuid));

-- the emails: nothing about a closed discussion goes to a member who was not invited
create or replace function public.note_visible_to(m uuid, target jsonb) returns boolean
language sql stable security definer set search_path = public as $$
  select (case
    when coalesce(target->>'ev', '') ~ '^[0-9a-f-]{36}$' then exists (
      select 1 from events ev where ev.id = (target->>'ev')::uuid
        and (ev.invited is null or ev.created_by = m or m = any(ev.invited)))
    when coalesce(target->>'s', '') ~ '^[0-9a-f-]{36}$' then exists (
      select 1 from spaces sp where sp.id = (target->>'s')::uuid and (
        sp.is_public
        or exists (select 1 from space_members sm where sm.space_id = sp.id and sm.member_id = m)
        or (sp.fixed and exists (select 1 from profiles p where p.id = m and p.is_inner))))
    else false end) and not public.note_hidden(target)
    and (coalesce(target->>'t', '') !~ '^[0-9a-f-]{36}$' or public.thread_open_to((target->>'t')::uuid, m));
$$;

-- "רקחות וטבחות" becomes a closed tag (added if it is not there yet)
do $$ begin
  update public.categories set restricted = true where name = 'רקחות וטבחות';
  if not found then
    insert into public.categories (name, sort) select 'רקחות וטבחות', coalesce(max(sort), 0) + 1 from public.categories on conflict do nothing;
    update public.categories set restricted = true where name = 'רקחות וטבחות';
  end if;
end $$;

select 'update 33 installed' as status;
