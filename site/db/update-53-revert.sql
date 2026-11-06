-- undoes update-53.sql: removes the shape rules and brings back the previous guard_thread
alter table public.posts drop constraint if exists posts_files_shape;
alter table public.posts drop constraint if exists posts_poll_shape;
alter table public.posts drop constraint if exists posts_sources_shape;
alter table public.posts drop constraint if exists posts_quote_shape;
alter table public.posts drop constraint if exists posts_forwarded_shape;
alter table public.reactions drop constraint if exists reactions_emoji_known;
drop function if exists public.post_files_ok(jsonb, uuid);
drop function if exists public.post_poll_ok(jsonb);
drop function if exists public.post_list_ok(jsonb);

create or replace function public.guard_thread() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and new.author is distinct from auth.uid() and not public.is_admin() then
    if new.title is distinct from old.title or new.abstract is distinct from old.abstract or new.kind is distinct from old.kind
       or new.pinned is distinct from old.pinned or new.space_id is distinct from old.space_id or new.author is distinct from old.author then
      raise exception 'רק כותב השרשור או ההנהלה יכולים לשנות את זה';
    end if;
  end if;
  return new;
end $$;
