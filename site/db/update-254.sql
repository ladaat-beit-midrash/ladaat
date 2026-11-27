-- update-254 (Moshe 27.11.2026, in the office chat: "תגדיר שאני אוכל גם לשלוח לך הודעות בהקלטה, ואתה תקבל את ההודעה או התמלול שלה,
-- לפי מה שיותר טוב ואיכותי"): a recording in the conversation of "המשרד".
--   1. office_chat.audio: the recording, in a private bucket "office" ("office:<member>/<random>.webm"); dur: its length in seconds.
--      The message's body is its text, written out by Gemini on the server (site/functions/ai, action "transcribe_office"), as
--      "אמר: …". So the chief manager reads the text, and can listen when it is not clear.
--   1b. office_chat.task: the chief manager's mark that a message is a task ('doing', 'done'), and when.
--   2. the bucket "office": audio only, up to 10MB; the management only reads and adds, each one in a folder of their own.
-- Undo: update-254-revert.sql
alter table public.office_chat add column if not exists audio text check (audio is null or audio ~ '^office:[0-9a-f-]{36}/[A-Za-z0-9_-]{8,64}\.(webm|ogg|m4a)$');
alter table public.office_chat add column if not exists dur int check (dur is null or dur between 0 and 600);
-- a message the chief manager took as a task (Moshe 27.11.2026: "זה לא מזהה אוטומטי אם זה משימה?"): 'doing', then 'done'. Written by the
-- server only (service_role): the management has no update on office_chat. The page shows it as a small mark on the message
alter table public.office_chat add column if not exists task text check (task is null or task in ('doing', 'done'));
alter table public.office_chat add column if not exists task_at timestamptz;

-- a recording is the writer's own: one in their own folder only
drop policy if exists "management writes to the office" on public.office_chat;
create policy "management writes to the office" on public.office_chat for insert
  with check (public.is_admin() and side = 'moshe' and status = 'new' and by_id = (select auth.uid())
    and task is null and (audio is null or split_part(substr(audio, 8), '/', 1) = (select auth.uid())::text));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('office', 'office', false, 10485760, array['audio/webm', 'audio/ogg', 'audio/mp4'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "ladaat read office" on storage.objects;
create policy "ladaat read office" on storage.objects for select to authenticated
  using (bucket_id = 'office' and (select public.is_admin()));
drop policy if exists "ladaat add office" on storage.objects;
create policy "ladaat add office" on storage.objects for insert to authenticated
  with check (bucket_id = 'office' and (select public.is_admin()) and (storage.foldername(name))[1] = (select auth.uid())::text);
