-- update-236 (משה 24.11.2026, מבקשה של יוסי): ״מי שביקש מעוזר AI יכול למחוק את זה לצמיתות, מחיקה שקטה, ושלא יכתוב הודעה במחיקה.״
-- ai_post_delete(p_id): מוחק לגמרי הודעה של עוזר AI (by_ai), בידי מי שביקש אותה (asked_by) או מנהל, ורק במקום שהוא רואה.
-- בלי ״ההודעה נמחקה״ במקומה ובלי שום סימן: השורה נמחקת. מה שתלוי בה נמחק איתה (סימונים, הערות בשוליים, הצבעות, תמלול, דיווחים:
-- ON DELETE CASCADE), תגובה אליה נשארת, ו-reply_to שלה מתרוקן (ON DELETE SET NULL). הציטוט שבתגובה הוא עותק שלה, ולכן לא נשבר.
-- הטריגר note_deleted רושם את המחיקה ב-deleted_rows, וכך היא יורדת גם מהדפדפנים האחרים.
-- הכלל הקיים על posts (״edit or delete own post״, רק author ולא by_ai) לא משתנה. בטוח להריץ שוב. ביטול: update-236-revert.sql.
create or replace function public.ai_post_delete(p_id uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  select id, space_id, by_ai, asked_by into r from posts where id = p_id;
  if not found then return true; end if;   -- already gone
  if not r.by_ai then raise exception 'not an AI post' using errcode = '42501'; end if;
  if not (r.asked_by = auth.uid() or public.is_admin()) then raise exception 'not yours' using errcode = '42501'; end if;
  if not public.can_see_space(r.space_id) then raise exception 'not your place' using errcode = '42501'; end if;
  delete from posts where id = p_id;
  return true;
end $$;
revoke all on function public.ai_post_delete(uuid) from public, anon;
grant execute on function public.ai_post_delete(uuid) to authenticated;

select 'עדכון 236 הותקן: מי שהפעיל את עוזר AI מוחק את התשובה לגמרי, בלי סימן' as status;
