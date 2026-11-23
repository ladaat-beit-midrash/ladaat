-- update-235 (משה 23.11.2026): סרטון עולה לאחסון רק לתיקייה של הצ'אט הפרטי של החבר עצמו עם עוזר AI. בא אחרי update-234.
-- files_video_own_ai_room: כלל מגביל (restrictive) על העלאה לסל 'files'. קובץ מסוג video/* (לפי הסוג שהדפדפן שלח, metadata.mimetype)
-- עולה רק לנתיב spaces/<שיחה>/<החבר>/…, כשהשיחה היא צ'אט פרטי שהחבר הוא החבר היחיד בו (הצ'אט שלו עם עוזר AI), והתיקייה היא שלו.
-- כל שאר הקבצים כמו קודם (הכלל הקיים, can_add_file, לא משתנה). בטוח להריץ שוב. ביטול: update-235-revert.sql.
create or replace function public.is_own_ai_room_path(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null
    and split_part(p_name, '/', 1) = 'spaces'
    and split_part(p_name, '/', 3) = auth.uid()::text
    and split_part(p_name, '/', 2) ~ '^[0-9a-f-]{36}$'
    and exists (
      select 1 from spaces s
      where s.id = split_part(p_name, '/', 2)::uuid and s.kind = 'chat' and not s.is_public and not s.fixed and s.deleted_at is null
        and (select count(*) from space_members m where m.space_id = s.id) = 1
        and exists (select 1 from space_members m where m.space_id = s.id and m.member_id = auth.uid()));
$$;
revoke all on function public.is_own_ai_room_path(text) from public, anon;
grant execute on function public.is_own_ai_room_path(text) to authenticated;

drop policy if exists files_video_own_ai_room on storage.objects;
create policy files_video_own_ai_room on storage.objects as restrictive for insert to authenticated
  with check (bucket_id <> 'files' or coalesce(metadata ->> 'mimetype', '') not like 'video/%' or public.is_own_ai_room_path(name));

select 'עדכון 235 הותקן: סרטון רק לצ''אט עוזר AI של החבר' as status;
