-- undo update 33: closed tags go; every tag is open again
drop policy if exists "closed tags hide threads" on public.threads;
drop policy if exists "closed tags guard thread writes" on public.threads;
drop policy if exists "closed tags guard thread edits" on public.threads;
drop policy if exists "closed tags hide posts" on public.posts;
drop policy if exists "closed tags guard posts" on public.posts;
drop policy if exists "closed tags hide notes" on public.notifications;

drop policy if exists "members read tags" on public.categories;
create policy "members read tags" on public.categories for select using (public.is_member());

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
    else false end) and not public.note_hidden(target);
$$;

drop function if exists public.thread_open_to(uuid, uuid);
drop function if exists public.tags_open_to(text[], uuid);
drop table if exists public.tag_access;
alter table public.categories drop column if exists restricted;

select 'update 33 reverted' as status;
