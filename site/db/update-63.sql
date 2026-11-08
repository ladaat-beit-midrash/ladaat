-- לדעת · update 63: חסימת חברים (הגדרה אישית).
-- חבר יכול לחסום חבר אחר. הטבלה פרטית: כל חבר רואה וכותב רק את השורות של עצמו, והחבר החסום אינו יודע.
-- כל עדכון (התראה, ולכן גם מייל, שנבנה מההתראות) מהחבר החסום אל החוסם פשוט לא נכתב.
-- הזמנה למרחב פרטי מחבר חסום אל החוסם אינה נכתבת, כך שאי אפשר לפתוח איתו שיחה פרטית; החבר החסום לא מקבל שום הודעה על כך.
-- הודעות של חבר חסום במרחבים משותפים נשארות, והאתר מכווץ אותן אצל החוסם בלבד. הנהלה אינה מושפעת בהתראות ובהזמנות מהנהלה.
-- אפשר להריץ פעמיים. ביטול: update-63-revert.sql
create table if not exists public.member_blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  blocked_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
alter table public.member_blocks enable row level security;
revoke all on public.member_blocks from anon;
grant select, insert, delete on public.member_blocks to authenticated;
drop policy if exists "own blocks" on public.member_blocks;
create policy "own blocks" on public.member_blocks for all to authenticated
  using (blocker_id = auth.uid()) with check (blocker_id = auth.uid());

-- התראה מחבר חסום אל החוסם לא נכתבת (SECURITY DEFINER: הפונקציה קוראת חסימות של אחרים, שה-RLS לא מראה לחבר עצמו)
create or replace function public.notes_skip_blocked() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.from_member is not null and new.kind <> 'admin'
     and exists (select 1 from public.member_blocks b where b.blocker_id = new.to_member and b.blocked_id = new.from_member) then
    return null;
  end if;
  return new;
end $$;
drop trigger if exists notes_skip_blocked on public.notifications;
create trigger notes_skip_blocked before insert on public.notifications for each row execute function public.notes_skip_blocked();

-- צירוף של החוסם למרחב פרטי שפתח החבר החסום לא נכתב
create or replace function public.members_skip_blocked() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.spaces s join public.member_blocks b on b.blocker_id = new.member_id and b.blocked_id = s.owner
             where s.id = new.space_id and not s.is_public) then
    return null;
  end if;
  return new;
end $$;
drop trigger if exists members_skip_blocked on public.space_members;
create trigger members_skip_blocked before insert on public.space_members for each row execute function public.members_skip_blocked();

select 'עדכון 63 הותקן' as status;
