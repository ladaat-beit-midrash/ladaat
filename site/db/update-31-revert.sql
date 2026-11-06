-- לדעת · undo of update 31
drop policy if exists "see own spaces" on public.spaces;
create policy "see own spaces" on public.spaces for select using (public.can_see_space(id));

select 'update 31 reverted' as status;
