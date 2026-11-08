-- update-58: phase 2a, what the page needs to read only the recent days and, on returning, only what changed. Undo with update-58-revert.sql.
-- Nothing here changes what anyone may see: the two reading functions run with the caller's own rights (security invoker), under the same rules.
-- The site keeps working without this file; with config.js recentDays it uses it, and without the file it falls back to reading everything.
-- Second version, before it ever ran on the live site, after code-reviewer's test (משרד\ביקורת\פרטיות-נשואים.md):
--   * the list of deletions holds only a fingerprint of each key, so it tells nothing about a private or married-only message or a member
--   * a change in what a member may see (membership, status, a closed or married tag, a removal) makes their next return a full read
--   * the two reading functions can be folded into each page's query (no SET, every name written in full), instead of running whole per page

-- reading messages by time, page after page, goes straight through an index (the sign-in and the keyset pages in site/db.js)
create index if not exists posts_time_id on public.posts (created_at, id);

-- when a row last changed, so a page coming back reads only what is newer than what it has
alter table public.posts add column if not exists updated_at timestamptz not null default now();
alter table public.threads add column if not exists updated_at timestamptz not null default now();
alter table public.reactions add column if not exists updated_at timestamptz not null default now();
alter table public.notifications add column if not exists updated_at timestamptz not null default now();
create index if not exists posts_updated on public.posts (updated_at);
create index if not exists threads_updated on public.threads (updated_at);
create index if not exists reactions_updated on public.reactions (updated_at);
create index if not exists notifications_updated on public.notifications (updated_at);

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists touch_updated_at on public.posts;
create trigger touch_updated_at before update on public.posts for each row execute function public.touch_updated_at();
drop trigger if exists touch_updated_at on public.threads;
create trigger touch_updated_at before update on public.threads for each row execute function public.touch_updated_at();
drop trigger if exists touch_updated_at on public.reactions;
create trigger touch_updated_at before update on public.reactions for each row execute function public.touch_updated_at();
drop trigger if exists touch_updated_at on public.notifications;
create trigger touch_updated_at before update on public.notifications for each row execute function public.touch_updated_at();

-- what was deleted, so a page coming back takes it away too: the table and a SHA-256 fingerprint of the row's key, nothing else.
-- A page compares fingerprints with the keys it already holds; anyone else learns only that something was deleted. Kept for 30 days.
-- Each entry also keeps where the row was (its space, the tags of its discussion) or whom it was for (a notification), and is shown only to
-- a member who could have seen it there: the same can_see_space and tags_open_to the rows themselves answer to (married-only included).
create table if not exists public.deleted_rows (
  id bigserial primary key,
  tbl text not null,
  h text not null,
  space_id uuid,
  tags text[],
  to_member uuid,
  at timestamptz not null default now()
);
alter table public.deleted_rows add column if not exists ref uuid;   -- the meeting an answer belonged to
create index if not exists deleted_rows_at on public.deleted_rows (at, id);
alter table public.deleted_rows enable row level security;
drop policy if exists "members read what was deleted" on public.deleted_rows;
drop policy if exists "members read what they could see" on public.deleted_rows;
-- who may see an entry: whoever could see the row itself. A message, a discussion or a mark: the same can_see_space and tags check the
-- discussions answer to. It calls tags_open_to with the caller's own id, as the owner: that function exists before update-57, after it and
-- after update-59 alike, and 57 closes it to members, so a rule calling it directly would refuse every member once 57 ran.
-- An answer to a meeting: whoever sees the meeting. A row keyed by a random id (a meeting, a simcha, a request, a place): every member,
-- since its fingerprint means nothing to one who never held it; and a simcha's wishes are open to all members anyway.
-- A notification, a vote and an invitation to a tag: only the member they belong to (to_member), and the management for the invitation.
-- The check sits in a schema of its own that the site's API does not serve (as update-59 does with "private"), so a browser cannot call it
-- to learn its own mark; and not in "private" itself, which update-59-revert drops.
create schema if not exists delta;
revoke all on schema delta from public;
grant usage on schema delta to authenticated;
drop function if exists delta.sees_deleted(uuid, text[]);
create or replace function delta.sees_deleted(tbl text, sp uuid, t text[], ref uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when tbl in ('posts', 'threads', 'reactions') then sp is not null and public.can_see_space(sp) and public.tags_open_to(coalesce(t, '{}'), auth.uid())
    when tbl = 'event_answers' then ref is not null and public.can_see_event(ref)
    when tbl in ('events', 'chavruta', 'simchas', 'simcha_wishes', 'spaces') then public.is_member()
    when tbl = 'tag_access' then public.is_admin()
    else false end;
$$;
revoke all on function delta.sees_deleted(text, uuid, text[], uuid) from public, anon;
grant execute on function delta.sees_deleted(text, uuid, text[], uuid) to authenticated;
create policy "members read what they could see" on public.deleted_rows for select to authenticated using (
  to_member = auth.uid() or delta.sees_deleted(tbl, space_id, tags, ref));

create or replace function public.note_deleted() returns trigger
language plpgsql security definer set search_path = public as $$
declare r jsonb := to_jsonb(old);   -- read as a document: a table without "id" (reactions) must not trip over the other branch
  sp uuid; tg text[]; who uuid; ev uuid;
begin
  if tg_table_name = 'notifications' then who := (r->>'to_member')::uuid;
  elsif tg_table_name in ('poll_votes', 'tag_access') then who := (r->>'member_id')::uuid;
  elsif tg_table_name = 'event_answers' then ev := (r->>'event_id')::uuid;
  elsif tg_table_name in ('events', 'chavruta', 'simchas', 'simcha_wishes', 'spaces') then null;
  elsif tg_table_name = 'threads' then sp := (r->>'space_id')::uuid; tg := array(select jsonb_array_elements_text(coalesce(r->'tags', '[]'::jsonb)));
  elsif tg_table_name = 'posts' then
    sp := (r->>'space_id')::uuid;
    select t.tags into tg from threads t where t.id = (r->>'thread_id')::uuid;
  elsif tg_table_name = 'reactions' then   -- reactions: where its message was. A message deleted together with it is already gone, and then the entry is shown to no one
    select p.space_id, t.tags into sp, tg from posts p left join threads t on t.id = p.thread_id where p.id = (r->>'post_id')::uuid;
  else return old;   -- a table this list does not know: nothing is written
  end if;
  -- the key exactly as the page writes it (site/db.js keyOf): its key columns joined by "|"
  insert into deleted_rows (tbl, h, space_id, tags, to_member, ref) values (tg_table_name, encode(sha256(convert_to(
    case tg_table_name
      when 'reactions' then (r->>'post_id') || '|' || (r->>'member_id') || '|' || (r->>'emoji')
      when 'poll_votes' then (r->>'post_id') || '|' || (r->>'member_id')
      when 'event_answers' then (r->>'event_id') || '|' || (r->>'member_id')
      when 'simcha_wishes' then (r->>'simcha_id') || '|' || (r->>'member_id')
      when 'tag_access' then (r->>'tag') || '|' || (r->>'member_id')
      else r->>'id' end, 'UTF8')), 'hex'),
    sp, tg, who, ev);
  -- the list stays short: a page away longer than this reads everything anyway
  delete from deleted_rows where at < now() - interval '30 days';
  return old;
end $$;
revoke execute on function public.note_deleted() from public, anon, authenticated;
drop trigger if exists note_deleted on public.posts;
create trigger note_deleted after delete on public.posts for each row execute function public.note_deleted();
drop trigger if exists note_deleted on public.threads;
create trigger note_deleted after delete on public.threads for each row execute function public.note_deleted();
drop trigger if exists note_deleted on public.reactions;
create trigger note_deleted after delete on public.reactions for each row execute function public.note_deleted();
drop trigger if exists note_deleted on public.notifications;
create trigger note_deleted after delete on public.notifications for each row execute function public.note_deleted();
-- the other tables whose deletions the page follows live (simchas and their wishes and tag invitations exist since updates 28 and 33)
do $$ declare t text; begin
  foreach t in array array['poll_votes', 'events', 'event_answers', 'chavruta', 'simchas', 'simcha_wishes', 'tag_access', 'spaces'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists note_deleted on public.%I', t);
      execute format('create trigger note_deleted after delete on public.%I for each row execute function public.note_deleted()', t);
    end if;
  end loop;
end $$;

-- The live connection stops sending deletions. Supabase sends a deleted row's key to every subscriber, past the reading rules, so a
-- married message's id, or who took back a mark, reached everyone. The page learns a deletion from the list above instead: its new
-- entries pass the reading rules on the live connection, and a page coming back reads them in the delta. The setting covers the whole
-- publication: a table the list does not follow loses its deletions live until the next read, as categories and space_members already do.
alter publication supabase_realtime set (publish = 'insert, update');
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'deleted_rows') then
    alter publication supabase_realtime add table public.deleted_rows;
  end if;
end $$;

-- what a member may see changed: their next return reads everything, because "only what changed" cannot take away rows they may no longer see.
-- member_id is the member concerned; empty means everyone (a tag or a place changed its rules, the management removed something).
create table if not exists public.access_changes (
  id bigserial primary key,
  member_id uuid,
  at timestamptz not null default now()
);
create index if not exists access_changes_at on public.access_changes (at, id);
alter table public.access_changes enable row level security;
drop policy if exists "members read their own changes" on public.access_changes;
create policy "members read their own changes" on public.access_changes for select to authenticated using (member_id = auth.uid() or member_id is null);

create or replace function public.note_access_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare r jsonb := to_jsonb(coalesce(new, old)); who uuid;
begin
  who := case tg_table_name
    when 'space_members' then (r->>'member_id')::uuid
    when 'tag_access' then (r->>'member_id')::uuid
    when 'member_marital' then (r->>'member_id')::uuid
    when 'profiles' then (r->>'id')::uuid
    else null end;   -- categories, spaces, threads and posts: everyone
  insert into access_changes (member_id) values (who);
  delete from access_changes where at < now() - interval '2 days';   -- a page away longer than an hour reads everything anyway
  return null;
end $$;
revoke execute on function public.note_access_change() from public, anon, authenticated;
drop trigger if exists note_access_change on public.space_members;
create trigger note_access_change after insert or delete on public.space_members for each row execute function public.note_access_change();
drop trigger if exists note_access_change on public.tag_access;
create trigger note_access_change after insert or delete on public.tag_access for each row execute function public.note_access_change();
drop trigger if exists note_access_change on public.profiles;
create trigger note_access_change after update of is_admin, is_inner on public.profiles for each row
  when (old.is_admin is distinct from new.is_admin or old.is_inner is distinct from new.is_inner) execute function public.note_access_change();
drop trigger if exists note_access_change on public.categories;
create trigger note_access_change after insert or update or delete on public.categories for each row execute function public.note_access_change();
drop trigger if exists note_access_change on public.spaces;
create trigger note_access_change after update of is_public, deleted_at on public.spaces for each row execute function public.note_access_change();
drop trigger if exists note_access_change on public.threads;
create trigger note_access_change after update of deleted_at, tags on public.threads for each row
  when (old.deleted_at is distinct from new.deleted_at or old.tags is distinct from new.tags) execute function public.note_access_change();
drop trigger if exists note_access_change on public.posts;
create trigger note_access_change after update of hidden_at on public.posts for each row
  when (old.hidden_at is distinct from new.hidden_at) execute function public.note_access_change();
-- married-only content (update-57): only where those columns and that table already exist
do $$ begin
  if to_regclass('public.member_marital') is not null then
    execute 'drop trigger if exists note_access_change on public.member_marital';
    execute 'create trigger note_access_change after insert or update or delete on public.member_marital for each row execute function public.note_access_change()';
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'spaces' and column_name = 'married_only') then
    execute 'drop trigger if exists note_access_change_married on public.spaces';
    execute 'create trigger note_access_change_married after update of married_only on public.spaces for each row execute function public.note_access_change()';
  end if;
end $$;

-- the discussions a sign-in reads in recent mode: new ones, pinned ones, and those with a recent message.
-- No SET and every name in full, so the database folds it into each keyset page's query instead of running it whole each time
create or replace function public.threads_active_since(since timestamptz) returns setof public.threads
language sql stable security invoker as $$
  select t.* from public.threads t
  where t.created_at >= since or t.pinned
     or exists (select 1 from public.posts p where p.thread_id = t.id and p.created_at >= since)
$$;
revoke execute on function public.threads_active_since(timestamptz) from public, anon;
grant execute on function public.threads_active_since(timestamptz) to authenticated;

-- the marks on the messages of the recent days
create or replace function public.reactions_since(since timestamptz) returns setof public.reactions
language sql stable security invoker as $$
  select r.* from public.reactions r join public.posts p on p.id = r.post_id where p.created_at >= since
$$;
revoke execute on function public.reactions_since(timestamptz) from public, anon;
grant execute on function public.reactions_since(timestamptz) to authenticated;
