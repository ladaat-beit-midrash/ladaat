-- ============================================================================
-- לדעת · update 31: private chats and private forums could not be saved
--   A member who opened a private space was refused by the database: the SELECT rule of spaces asked for
--   can_see_space(id), which needs a row in space_members, and that row can be added only after the space
--   exists and is visible to its owner. So the upsert of the space, its members and its posts all failed.
--   Now the owner of a space always sees it, unless it was removed.
-- Undo: update-31-revert.sql
-- ============================================================================

drop policy if exists "see own spaces" on public.spaces;
create policy "see own spaces" on public.spaces for select
  using (public.can_see_space(id) or (owner = auth.uid() and deleted_at is null));

select 'update 31 installed' as status;
