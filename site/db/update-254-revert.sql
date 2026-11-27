-- undo update-254: the recordings of the office chat. The messages stay, with their text; the files stay in the bucket until it is emptied by hand.
drop policy if exists "ladaat read office" on storage.objects;
drop policy if exists "ladaat add office" on storage.objects;
drop policy if exists "management writes to the office" on public.office_chat;
create policy "management writes to the office" on public.office_chat for insert
  with check (public.is_admin() and side = 'moshe' and status = 'new' and by_id = (select auth.uid()));
alter table public.office_chat drop column if exists audio;
alter table public.office_chat drop column if exists dur;
alter table public.office_chat drop column if exists task;
alter table public.office_chat drop column if exists task_at;
