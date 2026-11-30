-- undo update-259: members read source_cache again, as update-17 left it. This reopens the search words of members' questions to every member
grant select on public.source_cache to authenticated;
drop policy if exists "members read" on public.source_cache;
create policy "members read" on public.source_cache for select using (public.is_member());
