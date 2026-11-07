-- update-55: closes direct writing of notifications by members. Undo with update-55-revert.sql.
-- Run a day after update-54 and its site version are up, so no tab still writes them: a refused row would show that tab "לא נשמר".
-- The management still writes its own (a reminder, an answer to a contact).
drop policy if exists "members notify members" on public.notifications;
drop policy if exists "management notifies members" on public.notifications;   -- safe to run twice
create policy "management notifies members" on public.notifications for insert with check (public.is_admin());
