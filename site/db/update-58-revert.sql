-- undoes update-58.sql. A site with config.js recentDays falls back to reading everything once this has run.
drop function if exists public.threads_active_since(timestamptz);
drop function if exists public.reactions_since(timestamptz);
drop trigger if exists note_access_change on public.space_members;
drop trigger if exists note_access_change on public.tag_access;
drop trigger if exists note_access_change on public.profiles;
drop trigger if exists note_access_change on public.categories;
drop trigger if exists note_access_change on public.spaces;
drop trigger if exists note_access_change_married on public.spaces;
drop trigger if exists note_access_change on public.threads;
drop trigger if exists note_access_change on public.posts;
do $$ begin
  if to_regclass('public.member_marital') is not null then execute 'drop trigger if exists note_access_change on public.member_marital'; end if;
end $$;
drop function if exists public.note_access_change();
drop table if exists public.access_changes;
drop trigger if exists note_deleted on public.posts;
drop trigger if exists note_deleted on public.threads;
drop trigger if exists note_deleted on public.reactions;
drop trigger if exists note_deleted on public.notifications;
do $$ declare t text; begin
  foreach t in array array['poll_votes', 'events', 'event_answers', 'chavruta', 'simchas', 'simcha_wishes', 'tag_access', 'spaces'] loop
    if to_regclass('public.' || t) is not null then execute format('drop trigger if exists note_deleted on public.%I', t); end if;
  end loop;
end $$;
-- the live connection sends deletions again, as before update-58 (dropping deleted_rows below also takes it off the connection)
alter publication supabase_realtime set (publish = 'insert, update, delete, truncate');
drop function if exists public.note_deleted();
drop table if exists public.deleted_rows;
drop function if exists delta.sees_deleted(text, uuid, text[], uuid);
drop function if exists delta.sees_deleted(uuid, text[]);
drop schema if exists delta;
drop trigger if exists touch_updated_at on public.posts;
drop trigger if exists touch_updated_at on public.threads;
drop trigger if exists touch_updated_at on public.reactions;
drop trigger if exists touch_updated_at on public.notifications;
drop function if exists public.touch_updated_at();
drop index if exists public.posts_updated;
drop index if exists public.threads_updated;
drop index if exists public.reactions_updated;
drop index if exists public.notifications_updated;
alter table public.posts drop column if exists updated_at;
alter table public.threads drop column if exists updated_at;
alter table public.reactions drop column if exists updated_at;
alter table public.notifications drop column if exists updated_at;
drop index if exists public.posts_time_id;
