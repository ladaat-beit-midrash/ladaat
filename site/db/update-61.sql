-- update-61: the AI's tag suggestion for a discussion is kept in the database, so it no longer disappears on a reload
-- (סריקת-תקלות.md, item 11). Only the management sets or clears it. Undo with update-61-revert.sql.
alter table public.threads add column if not exists tag_suggest jsonb;

-- a member who is not the management cannot set or change a suggestion, on any path (the page writes it only for the management)
create or replace function public.guard_tag_suggest() returns trigger
language plpgsql set search_path = public as $$
begin
  if auth.uid() is null or public.is_admin() then return new; end if;
  if tg_op = 'INSERT' then new.tag_suggest := null;
  else new.tag_suggest := old.tag_suggest; end if;
  return new;
end $$;
drop trigger if exists guard_tag_suggest on public.threads;
create trigger guard_tag_suggest before insert or update of tag_suggest on public.threads for each row execute function public.guard_tag_suggest();
