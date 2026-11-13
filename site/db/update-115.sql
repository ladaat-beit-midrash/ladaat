-- לדעת · update 115: a message keeps the time it was written (13.11.2026, offline mode, Moshe)
-- A message written without a connection reaches the database later, and carries the time it was written on the member's computer
-- (created_at, as every message always did). The database takes that time only within reason; otherwise it uses its own time:
--   in the future (more than 5 minutes ahead: a wrong clock)            -> now()
--   older than 30 days                                                   -> now()   (nothing is refused)
--   earlier than the last message already in its discussion or chat     -> now()   (the order others already read is never broken)
-- The time it arrived is kept beside it (received_at). Only a new message: an edit (an upsert of a row that is there) never moves it,
-- and guard_post (update-80) already keeps created_at on every update.
-- Undo: update-115-revert.sql.

alter table public.posts add column if not exists received_at timestamptz not null default now();

create or replace function public.post_written_at() returns trigger
language plpgsql set search_path = public as $$
declare last_at timestamptz;
begin
  new.received_at := now();
  -- an upsert of a message that is already there: the update that follows keeps the stored time (guard_post)
  if new.id is not null and exists (select 1 from posts p where p.id = new.id) then return new; end if;
  if new.created_at is null or new.created_at > now() + interval '5 minutes' or new.created_at < now() - interval '30 days' then
    new.created_at := now();
    return new;
  end if;
  if new.thread_id is not null then
    select max(p.created_at) into last_at from posts p where p.thread_id = new.thread_id;
  else
    select max(p.created_at) into last_at from posts p where p.space_id = new.space_id and p.thread_id is null;
  end if;
  if last_at is not null and new.created_at < last_at then new.created_at := now(); end if;
  return new;
end $$;

drop trigger if exists post_written_at on public.posts;
create trigger post_written_at before insert on public.posts for each row execute function public.post_written_at();

select 'עדכון 115 הותקן' as status;
