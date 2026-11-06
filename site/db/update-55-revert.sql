-- undoes update-55.sql
drop policy if exists "management notifies members" on public.notifications;
create policy "members notify members" on public.notifications for insert with check (public.is_member());
