-- לדעת · update 73: any member may announce a simcha for any member (Moshe, 10.11.2026: "כל אחד יוכל לכתוב הודעת מזל טוב לכל חבר")
-- Until now (update-28) a member announced only about himself and the management about anyone. The announcer is still recorded
-- (created_by = the caller), and the announcer or the management still removes it. A wedding still marks the member as married (update 70).
-- Undo: update-73-revert.sql
drop policy if exists "announce a simcha" on public.simchas;
create policy "announce a simcha" on public.simchas for insert
  with check (public.is_member() and created_by = auth.uid()
    and exists (select 1 from public.profiles p where p.id = member_id));
