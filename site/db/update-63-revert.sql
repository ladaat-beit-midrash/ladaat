-- לדעת · ביטול עדכון 63: חסימת חברים. הטבלה והטריגרים נמחקים, וכל החסימות אובדות.
drop trigger if exists members_skip_blocked on public.space_members;
drop trigger if exists notes_skip_blocked on public.notifications;
drop function if exists public.members_skip_blocked();
drop function if exists public.notes_skip_blocked();
drop table if exists public.member_blocks;
select 'update 63 reverted' as status;
