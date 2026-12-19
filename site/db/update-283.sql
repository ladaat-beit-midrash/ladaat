-- לדעת · update 283: תשובה לגשר המייל בלי Reply-To (משה, 19.12.2026: ״אי אפשר להגיב באימוג׳י להודעה שיש לה כתובת לתשובה״)
-- privacy: הפונקציה החדשה bridge_reply_token מחזירה אסימון אישי של חבר (סוד), ולכן היא רק ל-service_role: נשללה מ-public, anon ו-authenticated, ובודקת את מפתח הגשר השמור. אין טבלה חדשה, אין עמודה חדשה, ואף חבר לא קורא אותה.
--   היא רק מוצאת איזה אסימון שייך למייל שהגשר שלח (לפי bridge_mails של update-282); כל הבדיקות של הפרסום עצמו נשארות ב-bridge_post, בלי שינוי: כתובת השולח היא כתובת החבר, הגשר דלוק, החבר עדיין רואה את המקום והדיון, בלי חסימה, וקצב.
-- privacy-test: site/functions/mailbridge/test.mjs (הקבוצות ״automatic״ ו-״replyRefs״) ו-site/tools/staging/bridge-reply-test.js (באתר הניסיון: חבר, זר, מייל לא מוכר, חבר שיצא מהגשר, שולח אחר, מקום שהחבר לא רואה, כפול, dry, ואין הרשאה ל-anon ולחבר).
-- privacy-review: נסקר בידי המנהל, 19.12.2026: פונקציה אחת, מפתח השרת ו-service_role בלבד, מחזירה אסימון ולא תוכן; הפרסום נבדק ב-bridge_post כמו היום.
-- married-trace: אין. לא נכתב דבר חדש ולא נקרא דבר מהאתר לחבר; הפונקציה קוראת רק את bridge_mails ואת bridge_tokens, שהן של השרת בלבד.
--
-- הרקע: מיילי הגשר יצאו עם Reply-To (הכתובת האישית עם האסימון), ו-Gmail לא נותן להגיב באימוג׳י על מייל כזה. עכשיו הם יוצאים בלי Reply-To, ותשובה רגילה
-- מגיעה לכתובת האתר עצמה. הגשר (mailbridge) מזהה את הדיון ואת החבר לפי In-Reply-To ו-References של התשובה, מול ה-Message-ID ששמרנו ב-update-282 (bridge_mails).
-- 1. bridge_reply_token(key, refs): מקבלת רשימת מזהים (הראשון קודם: המייל שהתשובה עונה עליו, ואחריו מהחדש לישן), ומחזירה את האסימון של החבר שנשלח אליו המייל,
--    למקום ולדיון של אותו מייל. אין התאמה: null, והמייל נשאר מייל רגיל בתיבת האתר. הפרסום עצמו נעשה ב-bridge_post, כמו תשובה לכתובת אישית.
-- נשען על update-40, 282. אפשר להריץ פעמיים. ביטול: update-283-revert.sql. מיילים ישנים (עם Reply-To ואסימון) ממשיכים לעבוד כמו קודם.

create or replace function public.bridge_reply_token(key text, refs text[]) returns text
language plpgsql security definer set search_path = public as $$
declare t text;
begin
  if not public.bridge_key_ok(key) then raise exception 'bad key'; end if;
  if refs is null or cardinality(refs) = 0 or cardinality(refs) > 30 then return null; end if;
  select tk.token into t
    from bridge_mails m
    join bridge_tokens tk on tk.member_id = m.member_id and tk.space_id = m.space_id and tk.thread_id is not distinct from m.thread_id   -- not tkey: the same, and it does not depend on that column
   where m.msgid = any(refs)
   order by array_position(refs, m.msgid), m.sent_at desc
   limit 1;
  return t;
end $$;
revoke all on function public.bridge_reply_token(text, text[]) from public, anon, authenticated;
grant execute on function public.bridge_reply_token(text, text[]) to service_role;

select 'עדכון 283 הותקן' as status;
