-- undoes update-54.sql. Run it only with a site version whose page writes notifications itself again, and after update-55-revert.sql if update-55 ran.
drop trigger if exists notes_on_post on public.posts;
drop trigger if exists notes_on_reaction on public.reactions;
drop trigger if exists notes_on_event on public.events;
drop trigger if exists notes_on_space_member on public.space_members;
drop trigger if exists post_in_its_space on public.posts;
drop function if exists public.chat_opened(uuid);
drop function if exists public.notes_on_post();
drop function if exists public.notes_on_reaction();
drop function if exists public.notes_on_event();
drop function if exists public.notes_on_space_member();
drop function if exists public.post_in_its_space();
drop function if exists public.note_send(uuid, text, text, jsonb);
drop function if exists public.note_place(text, text, text);
drop function if exists public.member_sees_space(uuid, uuid);
drop function if exists public.thread_viewed(uuid);

-- guard_thread as in update-53
create or replace function public.guard_thread() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_admin() then return new; end if;
  if new.author is distinct from old.author then
    raise exception 'רק כותב השרשור או ההנהלה יכולים לשנות את זה';
  end if;
  new.space_id := old.space_id;
  new.pinned := old.pinned;
  if old.author is distinct from auth.uid() then
    new.title := old.title;
    new.abstract := old.abstract;
    new.kind := old.kind;
    new.flavor := old.flavor;
    new.flavors := old.flavors;
    new.created_at := old.created_at;
    new.tags := coalesce(old.tags, '{}') || coalesce((
      select array_agg(g) from unnest(new.tags) g
      where g <> all (coalesce(old.tags, '{}'))
        and not exists (select 1 from categories c where c.name = g and c.restricted)), '{}');
  else
    new.tags := coalesce(new.tags, '{}') || coalesce((
      select array_agg(g) from unnest(old.tags) g
      where g <> all (coalesce(new.tags, '{}'))
        and exists (select 1 from categories c where c.name = g and c.restricted)), '{}');
  end if;
  return new;
end $$;
