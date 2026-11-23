-- פתק לכל חבר בצ'אט ״עוזר AI״ שלו, עם הכפתור הכחול ״הוספת מפתח AI אישי״ (משה 23.11.2026). להריץ בחי אחרי update-225 ו-update-232,
-- ואחרי שהאתר עלה עם 03b החדש (הכפתור). לפני השליחה: לכתוב את הנוסח למטה, ושמשה יאשר אותו.
--
-- איך נוצר הכפתור: כל הודעה של עוזר AI (by_ai, שאף חבר לא יכול לכתוב) ששורתה האחרונה היא בדיוק ״אפשר לחבר מפתח כאן:״ מקבלת בדף,
-- מתחת לבועה, את הכפתור הכחול ״הוספת מפתח AI אישי״ אל __aikey (03b-content-sources-profiles.js, keyCta). ולכן השורה האחרונה של הנוסח
-- חייבת להיות ״אפשר לחבר מפתח כאן:״, בלי שום דבר אחריה.
--
-- למי: כל חבר שלא הוסר, חוץ מ״לדעת את השם״ (50d832e4-4cbe-47dd-9482-544e40d8c7e4), חוץ ממי שכבר יש לו מפתח (member_ai_keys, או מפתח אתר
-- ששמור לו ב-settings.ai.keyOwner), ופעם אחת בלבד: ai_notes_sent שומר שהפתק 'key-invite-1' נשלח לו. הרצה שנייה לא שולחת שוב.
-- ההודעה נכתבת בצ'אט הפרטי שלו עם עוזר AI (ai_room_of: אם אין לו, הוא נוצר), ולא בשום מקום אחר.
--
-- קודם, כדי לראות כמה יקבלו: להריץ רק את ה-select שבסוף הקובץ (בהערה).
do $$
declare
  note text := 'כאן הנוסח של הפתק, בלשון יחיד. פסקה אחת או שתיים.' || E'\n' ||
               'אפשר לחבר מפתח כאן:';          -- השורה האחרונה חייבת להישאר כמו שהיא
  m record; sid uuid; pid uuid; kept jsonb; n int := 0;
begin
  if position('כאן הנוסח של הפתק' in note) > 0 then raise exception 'צריך לכתוב קודם את הנוסח המאושר'; end if;
  if note !~ E'(^|\\n)אפשר לחבר מפתח כאן:\\s*$' then raise exception 'השורה האחרונה של הנוסח חייבת להיות ״אפשר לחבר מפתח כאן:״'; end if;
  select coalesce(value -> 'keyOwner', '{}'::jsonb) into kept from settings where key = 'ai';
  for m in
    select p.id from profiles p
    where p.removed_at is null
      and p.id <> '50d832e4-4cbe-47dd-9482-544e40d8c7e4'
      and not exists (select 1 from member_ai_keys k where k.member_id = p.id)
      and not exists (select 1 from jsonb_each_text(coalesce(kept, '{}'::jsonb)) o where o.value = p.id::text)
      and not exists (select 1 from ai_notes_sent s where s.member_id = p.id and s.note_key = 'key-invite-1')
  loop
    sid := public.ai_room_of(m.id);
    insert into posts (space_id, author, by_ai, asked_by, text) values (sid, null, true, m.id, note) returning id into pid;
    insert into ai_notes_sent (member_id, note_key, post_id) values (m.id, 'key-invite-1', pid) on conflict do nothing;
    n := n + 1;
  end loop;
  raise notice 'הפתק נשלח ל-% חברים', n;
end $$;

-- כמה יקבלו (בלי לשלוח):
-- select count(*) from profiles p where p.removed_at is null and p.id <> '50d832e4-4cbe-47dd-9482-544e40d8c7e4'
--   and not exists (select 1 from member_ai_keys k where k.member_id = p.id)
--   and not exists (select 1 from ai_notes_sent s where s.member_id = p.id and s.note_key = 'key-invite-1');
