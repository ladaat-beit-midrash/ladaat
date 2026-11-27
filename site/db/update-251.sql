-- update-251 (אבטחה ופרטיות, 27.11.2026, ממצא 1 מ-8.11, המנהל: ״סיכון 4 לפני כל השאר״): סימון לנשואים בדיעבד, כשרווק השאיר עקבה.
-- update-59 עוצר את ההנהלה מלסמן לנשואים תגית קיימת, דיון או מקום, כשחבר שאינו מסומן כנשוי השתתף בהם. אבל ההשתתפות נספרה רק
-- בהודעות, בסימונים, בהצבעות ובמעקב, ובמקום רק בחברי המקום ובכותבי ההודעות. מה שנבנה אחרי 59 לא נספר: הערה בשוליים, תגובה עליה,
-- לייק להערה, שמירה, ״לעיון בהמשך״ והצעת תגית. רווק שהשאיר אחת מהן ראה אותה נעלמת, וידע שהוחרג (נבדק באתר הבדיקה ב-27.11: 20 מקרים).
--   • married_blocked_thread: גם כותב הדיון, הערות בשוליים על הודעות הדיון, תגובות ולייקים עליהן, saved_items, ‏saved_later ו-tag_proposals.
--   • married_blocked_space: גם כל אלה בכל דיון במקום, ועוד סימון, הצבעה ומעקב.
-- שלושת השומרים (guard_tag_marks, ‏guard_thread_marks, ‏guard_space_marks) קוראים לשתי הפונקציות האלה, ולכן הם לא משתנים.
-- הבדיקה: node site\tools\tests\privacy-leaks.js --marks (נכשלה ב-20 מקרים לפני העדכון). בטוח להריץ שוב. ביטול: update-251-revert.sql.

create or replace function public.married_blocked_thread(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select m from (
      select th.author as m from threads th where th.id = t and th.author is not null
      union select p.author from posts p where p.thread_id = t and p.author is not null
      union select p.asked_by from posts p where p.thread_id = t and p.asked_by is not null
      union select r.member_id from reactions r join posts p on p.id = r.post_id where p.thread_id = t
      union select v.member_id from poll_votes v join posts p on p.id = v.post_id where p.thread_id = t
      union select f.member_id from follows f where f.thread_id = t and f.following
      union select n.author from margin_notes n join posts p on p.id = n.post_id where p.thread_id = t
      union select nr.author from margin_note_replies nr join margin_notes n on n.id = nr.note_id join posts p on p.id = n.post_id where p.thread_id = t
      union select nl.member_id from margin_note_likes nl join margin_notes n on n.id = nl.note_id join posts p on p.id = n.post_id where p.thread_id = t
      union select s.member_id from saved_items s where s.thread_id = t
      union select s.member_id from saved_later s where s.thread_id = t
      union select tp.by_member from tag_proposals tp where tp.thread_id = t
    ) x where not public.married_ok(x.m));
$$;

create or replace function public.married_blocked_space(s uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from space_members m where m.space_id = s and not public.married_ok(m.member_id))
      or exists (select 1 from posts p where p.space_id = s and p.author is not null and not public.married_ok(p.author))
      or exists (select 1 from posts p where p.space_id = s and p.asked_by is not null and not public.married_ok(p.asked_by))
      or exists (select 1 from threads th where th.space_id = s and public.married_blocked_thread(th.id));
$$;
revoke all on function public.married_blocked_thread(uuid), public.married_blocked_space(uuid) from public, anon, authenticated;
