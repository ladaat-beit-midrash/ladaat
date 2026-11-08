-- לדעת · ביטול עדכון 64: המועדפים נמחקים, וחסימות חוזרות לרמה אחת (הודעות מכווצות).
drop trigger if exists notes_on_favorite on public.posts;
drop function if exists public.notes_on_favorite();
drop table if exists public.member_favorites;
alter table public.member_blocks drop constraint if exists member_blocks_level_check;
alter table public.member_blocks drop column if exists level;
create or replace function public.members_skip_blocked() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.spaces s join public.member_blocks b on b.blocker_id = new.member_id and b.blocked_id = s.owner
             where s.id = new.space_id and not s.is_public) then
    return null;
  end if;
  return new;
end $$;
select 'update 64 reverted' as status;
