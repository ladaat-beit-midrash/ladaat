-- update-53: what a member writes directly to the database must have the shape the page expects, and a thread stays its author's.
-- Undo with update-53-revert.sql.
--
-- A member can write to the database without going through the page, so these rules live here:
--   posts.files: only real attachments under the post's own space, never content inside the post
--   posts.poll, sources, quote, forwarded: the shape the page draws; a wrong shape stopped the site loading for everyone
--   reactions.emoji: only the marks the site offers (EMOJI and CHAT_EMOJI in kikar.html)
--   guard_thread: the old one was skipped when a member named himself as the author

-- used by check constraints, so members need EXECUTE; they run as the caller and read nothing
create or replace function public.post_files_ok(f jsonb, space uuid) returns boolean
language sql immutable set search_path = pg_catalog as $$
  select case
    when f is null or jsonb_typeof(f) = 'null' then true
    when jsonb_typeof(f) <> 'array' or jsonb_array_length(f) > 50 then false
    else not exists (
      select 1 from jsonb_array_elements(f) e
      where jsonb_typeof(e) <> 'object'
         or e ? 'data'
         or jsonb_typeof(e->'path') is distinct from 'string'
         or e->>'path' not like 'spaces/' || space::text || '/%'
         or e->>'path' like '%..%'
         or jsonb_typeof(e->'type') is distinct from 'string'
         or e->>'type' !~ '^(image/|audio/|application/pdf$)'
         or e->>'type' ~* 'svg'
         or coalesce(jsonb_typeof(e->'name'), 'string') <> 'string')
  end;
$$;

create or replace function public.post_poll_ok(p jsonb) returns boolean
language sql immutable set search_path = pg_catalog as $$
  select case
    when p is null or jsonb_typeof(p) = 'null' then true
    when jsonb_typeof(p) <> 'object' or jsonb_typeof(p->'q') is distinct from 'string' or jsonb_typeof(p->'opts') is distinct from 'array' then false
    when jsonb_array_length(p->'opts') > 50 then false
    else not exists (select 1 from jsonb_array_elements(p->'opts') o where jsonb_typeof(o) <> 'string')
  end;
$$;

create or replace function public.post_list_ok(l jsonb) returns boolean
language sql immutable set search_path = pg_catalog as $$
  select case
    when l is null or jsonb_typeof(l) = 'null' then true
    when jsonb_typeof(l) <> 'array' then false
    else not exists (select 1 from jsonb_array_elements(l) x where jsonb_typeof(x) <> 'object')
  end;
$$;

alter table public.posts add constraint posts_files_shape check (public.post_files_ok(files, space_id));
alter table public.posts add constraint posts_poll_shape check (public.post_poll_ok(poll));
alter table public.posts add constraint posts_sources_shape check (public.post_list_ok(sources));
alter table public.posts add constraint posts_quote_shape check (quote is null or jsonb_typeof(quote) in ('object', 'null'));
alter table public.posts add constraint posts_forwarded_shape check (forwarded is null or jsonb_typeof(forwarded) in ('object', 'null'));
alter table public.reactions add constraint reactions_emoji_known check (emoji in ('👍', '🙏', '💡', '❤️', '😮', '💪', '😊', '😢', '🤝'));

-- Who may change what in a thread, for anyone but the management and the server:
--   nobody changes the author or moves the thread to another space
--   its author edits the rest, except pinning, and cannot take off a closed tag
--   any other member changes only the view count, and may add ordinary tags (a feature of the site, tagEditor)
-- A disallowed field keeps its old value instead of refusing the row: the page sends the whole row just to count a view,
-- and a row a few seconds old (or created_at, which the page holds in milliseconds) must not lose the view or show an error.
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
