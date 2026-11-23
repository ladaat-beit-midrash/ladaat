-- ביטול update-235
drop policy if exists files_video_own_ai_room on storage.objects;
drop function if exists public.is_own_ai_room_path(text);
select 'עדכון 235 בוטל' as status;
