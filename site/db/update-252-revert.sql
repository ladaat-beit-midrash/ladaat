-- undo update-252: the page "המשרד" in ניהול. The tasks that were sent are lost.
drop trigger if exists office_task_touch on public.office_tasks;
drop function if exists public.office_task_touch();
drop table if exists public.office_tasks;
delete from public.settings where key = 'office_map';
drop policy if exists "members read settings" on public.settings;
create policy "members read settings" on public.settings for select using (public.is_member());
