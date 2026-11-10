-- לדעת · undo update 71: back to update-28's rule (a member about himself, the management about anyone)
drop policy if exists "announce a simcha" on public.simchas;
create policy "announce a simcha" on public.simchas for insert
  with check (public.is_member() and created_by = auth.uid() and (member_id = auth.uid() or public.is_admin()));
