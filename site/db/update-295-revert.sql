-- ביטול update-295: חוזרים ל-update-115 (שעת הכתיבה היא שעת ההודעה)
drop trigger if exists post_written_keep on public.posts;
drop function if exists public.post_written_keep();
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

alter table public.posts drop column if exists written_at;
select 'עדכון 295 בוטל' as status;
