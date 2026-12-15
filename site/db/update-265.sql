-- update-265 (ביצועים ב, 15.12.2026): אינדקס GIN על threads.tags.
-- שימוש אמיתי: המדיניות ״closed tags hide posts״ על posts מריצה בכל קריאה של הודעות את private.closed_threads():
--   select th.id from threads th where th.tags <> '{}' and th.tags && (select private.closed_tags())
-- עד היום זו סריקה של כל הדיונים בכל קריאה. עם האינדקס היא מגיעה ישר לדיונים עם התגיות הסגורות (ואם אין כאלה, לאף אחד).
-- ב-EXPLAIN באתר הניסיון: Bitmap Index Scan on threads_tags_gin (ראו את הדוח של ״ביצועים ב״).
-- שאר הרעיונות בחבילה (97–102, 109–111) נבדקו מול השאילתות והמדיניות, ולא נוסף אינדקס שאין לו שימוש. הפירוט בדוח.
-- privacy: אינדקס בלבד, בלי פונקציה ובלי תוכן, ומה שכל אחד רואה לא משתנה. בטוח להריץ שוב. ביטול: update-265-revert.sql.
create index if not exists threads_tags_gin on public.threads using gin (tags);
select 'עדכון 265 הותקן: אינדקס GIN על threads.tags' as status;
