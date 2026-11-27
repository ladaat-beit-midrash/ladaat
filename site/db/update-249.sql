-- update-249 (בדיקות, 27.11.2026, דוח האבטחה מ-23.11 סעיף 2, המנהל: ״מפתח AI שמודבק בהודעה יוסתר״): מפתח של Google (Gemini) שחבר הדביק
-- בהודעה, בטעות או כדי לבקש עזרה, לא נשמר במסד. עד עכשיו השרת הסתיר אותו רק במה שנשלח למודל (ai/index.ts), וההודעה עצמה נשמרה עם המפתח,
-- ובפורום פתוח כל החברים ראו אותו.
--   • hide_ai_keys(text): מחליף כל מפתח בצורה הידועה (AIza + 30 תווים ומעלה, וגם הצורה החדשה AQ. + 20 ומעלה) ב-״[מפתח הוסתר]״.
--     אותו ביטוי כמו בשרת, כדי שהשניים יסכימו.
--   • טריגר לפני כתיבה ועריכה על posts.text, ‏margin_notes.text ו-margin_note_replies.text. זה חל על כל דרך כתיבה: הדף, השרת והניהול.
--   • ניקוי חד-פעמי של הודעות, הערות ותגובות שכבר נשמרו עם מפתח. נוגע רק בשורות שיש בהן מפתח, ובעמודת הטקסט בלבד (edited_at לא משתנה).
-- בטוח להריץ שוב. ביטול: update-249-revert.sql (מסיר את הטריגרים; את המפתחות שהוסתרו אי אפשר להחזיר, וזו הכוונה).

create or replace function public.hide_ai_keys(t text) returns text
language sql immutable set search_path = public as $$
  select regexp_replace(t, '(^|[^0-9A-Za-z_-])(AIza[0-9A-Za-z_-]{30,}|AQ\.[0-9A-Za-z_-]{20,})', '\1[מפתח הוסתר]', 'g')
$$;
grant execute on function public.hide_ai_keys(text) to authenticated, service_role;

create or replace function public.hide_ai_keys_row() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.text ~ '(AIza|AQ\.)' then new.text := public.hide_ai_keys(new.text); end if;
  return new;
end $$;
revoke execute on function public.hide_ai_keys_row() from public, anon, authenticated;

-- the name begins with "a": Postgres runs a table's before-triggers by name, so the key is gone before any other trigger sees the text
drop trigger if exists a_hide_ai_keys on public.posts;
create trigger a_hide_ai_keys before insert or update of text on public.posts for each row execute function public.hide_ai_keys_row();
drop trigger if exists a_hide_ai_keys on public.margin_notes;
create trigger a_hide_ai_keys before insert or update of text on public.margin_notes for each row execute function public.hide_ai_keys_row();
drop trigger if exists a_hide_ai_keys on public.margin_note_replies;
create trigger a_hide_ai_keys before insert or update of text on public.margin_note_replies for each row execute function public.hide_ai_keys_row();

-- what was saved before this update
update public.posts set text = public.hide_ai_keys(text)
  where text ~ '(AIza[0-9A-Za-z_-]{30,}|AQ\.[0-9A-Za-z_-]{20,})' and text <> public.hide_ai_keys(text);
update public.margin_notes set text = public.hide_ai_keys(text)
  where text ~ '(AIza[0-9A-Za-z_-]{30,}|AQ\.[0-9A-Za-z_-]{20,})' and text <> public.hide_ai_keys(text);
update public.margin_note_replies set text = public.hide_ai_keys(text)
  where text ~ '(AIza[0-9A-Za-z_-]{30,}|AQ\.[0-9A-Za-z_-]{20,})' and text <> public.hide_ai_keys(text);
