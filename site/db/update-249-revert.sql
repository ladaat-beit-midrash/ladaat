-- ביטול update-249: הטריגרים שמסתירים מפתח AI בהודעה יורדים. מפתחות שכבר הוסתרו נשארים מוסתרים (אי אפשר להחזיר אותם, וזו הכוונה).
drop trigger if exists a_hide_ai_keys on public.posts;
drop trigger if exists a_hide_ai_keys on public.margin_notes;
drop trigger if exists a_hide_ai_keys on public.margin_note_replies;
drop function if exists public.hide_ai_keys_row();
drop function if exists public.hide_ai_keys(text);
