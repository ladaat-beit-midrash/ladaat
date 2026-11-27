-- update-250 (עוזר AI והניהול, 27.11.2026, משה אישר את ההדמיה ״מאשר״): מפתח שחבר הדביק בכל מקום אחר באתר.
-- מאז update-249 מפתח AI בהודעה, בהערה בשוליים או בתגובה עליה נשמר כ-״[מפתח הוסתר]״. בצ'אט ״עוזר AI״ של החבר עוזר AI כבר עונה על זה
-- בעצמו (functions/ai, AI_KEY_PASTED_TEXT). מעכשיו, כשהמפתח הודבק בדיון, בצ'אט אחר או בשוליים, החבר מקבל את אותה הודעה, בשקט:
--   ״נראה שהדבקת מפתח <המקום>. הוא הוסתר שם, ואף אחד לא רואה אותו. / רוצה לחבר אותו כמפתח האישי שלך?״
--   • בצ'אט ״עוזר AI״ שלו בלבד (ai_room_of, update-225), כהודעה של עוזר AI (by_ai). במקום הציבורי לא מופיע דבר.
--   • פעם אחת ביום לכל היותר (לפי שעון ישראל), וגם הבועה של הצ'אט עצמו נספרת.
--   • הדף מצייר לידה ״חיבור מפתח״, כפתור עדין לדף המפתח (03b). את המפתח עצמו לא שומרים בשום מקום, ולכן מדביקים אותו שם שוב.
--   • המקום: ״בדיון ״<כותרת>״״, ״בצ'אט ״<שם>״״, ״בהערה בשוליים״ או ״בתגובה על הערה בשוליים״. רק מקום שהחבר עצמו כתב בו.
--   • מפתח חדש נחשב כשמספר ה-״[מפתח הוסתר]״ בטקסט גדל: הדף מסתיר את המפתח עוד לפני השמירה (site/db.js, keyHide), ולכן הטריגר רואה כבר
--     את הסימן ולא את המפתח.
--   • ההודעה לעולם לא עוצרת את השמירה: כל תקלה בה נבלעת.
-- בטוח להריץ שוב. ביטול: update-250-revert.sql (מחזיר את הטריגר של 249 כמו שהיה).

create or replace function public.key_pasted_note(p_member uuid, p_where text) returns void
language plpgsql security definer set search_path = public as $$
declare room uuid;
begin
  if p_member is null then return; end if;
  if not exists (select 1 from profiles where id = p_member and removed_at is null) then return; end if;
  room := public.ai_room_of(p_member);
  if exists (select 1 from posts where space_id = room and by_ai and not deleted and text like 'נראה שהדבקת מפתח%'
               and (created_at at time zone 'Asia/Jerusalem')::date = (now() at time zone 'Asia/Jerusalem')::date) then return; end if;
  insert into posts (space_id, author, by_ai, asked_by, text)
    values (room, null, true, p_member,
      'נראה שהדבקת מפתח ' || p_where || '. הוא הוסתר שם, ואף אחד לא רואה אותו.' || E'\n' || 'רוצה לחבר אותו כמפתח האישי שלך?');
end $$;
revoke all on function public.key_pasted_note(uuid, text) from public, anon, authenticated;

-- the trigger of update-249, and now also the note. security definer, so the note may be written in the member's AI room as עוזר AI
create or replace function public.hide_ai_keys_row() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  mark constant text := '[מפתח הוסתר]';
  j jsonb; who uuid; w text; n_new int; n_old int := 0;
begin
  if new.text ~ '(AIza|AQ\.)' then new.text := public.hide_ai_keys(new.text); end if;
  if position(mark in coalesce(new.text, '')) = 0 then return new; end if;
  n_new := (char_length(new.text) - char_length(replace(new.text, mark, ''))) / char_length(mark);
  if tg_op = 'UPDATE' and old.text is not null then
    n_old := (char_length(old.text) - char_length(replace(old.text, mark, ''))) / char_length(mark);
  end if;
  if n_new <= n_old then return new; end if;
  begin
    j := to_jsonb(new);
    who := nullif(j->>'author', '')::uuid;
    if who is null then return new; end if;
    if tg_table_name = 'posts' then
      if coalesce((j->>'by_ai')::boolean, false) then return new; end if;
      if j->>'thread_id' is not null then
        select 'בדיון ״' || left(btrim(title), 60) || '״' into w from threads where id = (j->>'thread_id')::uuid and nullif(btrim(title), '') is not null;
      else
        -- the member's own chat with עוזר AI (a chat whose one member is he): עוזר AI answers there itself, the same words
        if exists (select 1 from spaces s where s.id = (j->>'space_id')::uuid and s.kind = 'chat' and not s.is_public
                     and (select count(*) from space_members m where m.space_id = s.id) = 1
                     and exists (select 1 from space_members m where m.space_id = s.id and m.member_id = who)) then return new; end if;
        select case when nullif(btrim(name), '') is null then 'בצ''אט' else 'בצ''אט ״' || left(btrim(name), 60) || '״' end into w
          from spaces where id = (j->>'space_id')::uuid;
      end if;
    elsif tg_table_name = 'margin_notes' then w := 'בהערה בשוליים';
    elsif tg_table_name = 'margin_note_replies' then w := 'בתגובה על הערה בשוליים';
    end if;
    perform public.key_pasted_note(who, coalesce(w, 'באתר'));
  exception when others then null;   -- the note never stops the member's own save
  end;
  return new;
end $$;
revoke execute on function public.hide_ai_keys_row() from public, anon, authenticated;

select 'עדכון 250 הותקן: מפתח שהודבק בכל מקום, הודעה שקטה בצ''אט עוזר AI' as status;
