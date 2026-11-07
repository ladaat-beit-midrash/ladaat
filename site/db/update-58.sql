-- update-58: phase 2a, what the page needs to read only the recent days and, on returning, only what changed. Undo with update-58-revert.sql.
-- Nothing here changes what anyone may see: the two functions run with the caller's own rights (security invoker), under the same rules.
-- The site keeps working without this file; with config.js recentDays it uses it, and without the file it falls back to reading everything.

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

-- what was deleted, so a page coming back takes it away too. Only the table and the row's key; kept for 30 days
create table if not exists public.deleted_rows (
  id bigserial primary key,
  tbl text not null,
  key text not null,
  at timestamptz not null default now()
);
create index if not exists deleted_rows_at on public.deleted_rows (at, id);
alter table public.deleted_rows enable row level security;
drop policy if exists "members read what was deleted" on public.deleted_rows;
create policy "members read what was deleted" on public.deleted_rows for select to authenticated using (public.is_member());

create or replace function public.note_deleted() returns trigger
language plpgsql security definer set search_path = public as $$
declare r jsonb := to_jsonb(old);   -- read as a document: a table without "id" (reactions) must not trip over the other branch
begin
  insert into deleted_rows (tbl, key) values (tg_table_name,
    case tg_table_name when 'reactions' then (r->>'post_id') || '|' || (r->>'member_id') || '|' || (r->>'emoji') else r->>'id' end);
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

-- the discussions a sign-in reads in recent mode: new ones, pinned ones, and those with a recent message
create or replace function public.threads_active_since(since timestamptz) returns setof public.threads
language sql stable security invoker set search_path = public as $$
  select t.* from threads t
  where t.created_at >= since or t.pinned
     or exists (select 1 from posts p where p.thread_id = t.id and p.created_at >= since)
$$;
revoke execute on function public.threads_active_since(timestamptz) from public, anon;
grant execute on function public.threads_active_since(timestamptz) to authenticated;

-- the marks on the messages of the recent days
create or replace function public.reactions_since(since timestamptz) returns setof public.reactions
language sql stable security invoker set search_path = public as $$
  select r.* from reactions r join posts p on p.id = r.post_id where p.created_at >= since
$$;
revoke execute on function public.reactions_since(timestamptz) from public, anon;
grant execute on function public.reactions_since(timestamptz) to authenticated;
