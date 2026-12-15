-- ביטול update-272: מוריד את ״הצעה לנדון השבוע״ (ההצעות נמחקות).
begin;
drop function if exists public.week_proposals();
drop function if exists public.week_propose(uuid, boolean);
drop function if exists public.week_can_propose(uuid);
drop function if exists public.week_start_il();
drop table if exists public.week_proposals;
commit;
