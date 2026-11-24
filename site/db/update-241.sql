-- update-241 (עיצוב ודף הבית, 24.11.2026; הדיווח של יוסי: ״צריך שכתיבת הערה בשוליים ותגובה יתייגו אוטומטית״)
-- ״השב״ על הערה בשוליים, או על תגובה לה, פותח עכשיו את שורת התגובה עם @ של מי שעונים לו (16-postmodern.js: mnReplyTo).
-- עד עכשיו notes_on_margin_reply (update-231) הודיע רק לכותב ההערה, ורק על התגובה הראשונה. תיוג בתוך תגובה לא הודיע לאף אחד.
-- עכשיו כל מי שתויג ב-@ בתגובה מקבל הודעה מסוג tag, כמו תיוג בהערה עצמה (update-216), עד עשרה בתגובה אחת.
-- כותב ההערה מקבל את ההודעה הרגילה על התגובה הראשונה, כמו קודם. כשהוא גם תויג, הוא מקבל רק את הודעת התיוג.
-- הפרטיות: חבר שתויג ולא רואה את המקום, כמו פורום פרטי, צ'אט פרטי או תוכן לנשואים, לא מקבל כלום. הבדיקה נעשית פעמיים:
-- כאן (member_sees_space, ו-thread_open_to לדיון לנשואים בתוך מקום פתוח), וב-note_send עצמה (note_visible_to, update-57: נשואים, חברי המקום, הדיון וההודעה).
-- ביטול: update-241-revert.sql

create or replace function public.notes_on_margin_reply() returns trigger
language plpgsql security definer set search_path = public as $$
declare mn record; po record; who text; th_title text; flat text; m record; n int := 0; tagged uuid[] := '{}';
begin
  if auth.uid() is null then return new; end if;
  select n0.id, n0.author, n0.post_id into mn from margin_notes n0 where n0.id = new.note_id;
  if mn.id is null then return new; end if;
  select p.id, p.space_id, p.thread_id into po from posts p where p.id = mn.post_id;
  if po.id is null then return new; end if;
  select name into who from profiles where id = new.author;
  if po.thread_id is not null then select title into th_title from threads where id = po.thread_id; end if;
  -- the tagged members; the longest names first, so "@משה כהן" does not also tag "@משה"
  if position('@' in new.text) > 0 then
    flat := regexp_replace(new.text, '\s+', ' ', 'g');
    for m in select pr.id, btrim(regexp_replace(pr.name, '\s+', ' ', 'g')) nm from profiles pr
             where pr.id <> new.author and btrim(coalesce(pr.name, '')) <> '' order by length(pr.name) desc loop
      if position('@' || m.nm in flat) > 0 then
        flat := replace(flat, '@' || m.nm, '');
        -- only a member who sees the place (a private forum or chat: its members; married content: the married), so neither the title nor the words
        -- reach anyone else. note_send checks it again (update-57: note_visible_to)
        continue when not public.member_sees_space(m.id, po.space_id)
          or (po.thread_id is not null and not public.thread_open_to(po.thread_id, m.id));
        perform public.note_send(m.id, 'tag',
          coalesce(who, 'מישהו') || ' תייג אותך בתגובה על הערה בשוליים' || case when th_title is not null then ' בדיון "' || public.note_plain(th_title, 80) || '"' else '' end
            || ': «' || public.note_plain(new.text, 60) || '»',
          jsonb_build_object('s', po.space_id, 't', po.thread_id, 'p', po.id));
        tagged := tagged || m.id;
        n := n + 1; exit when n >= 10;
      end if;
    end loop;
  end if;
  -- the note's writer, on the first reply only (the next ones are seen in the thread itself), unless he was tagged just now
  if mn.author = new.author or mn.author = any(tagged) then return new; end if;
  if exists (select 1 from margin_note_replies r where r.note_id = new.note_id and r.id <> new.id) then return new; end if;
  perform public.note_send(mn.author, 'reply',
    coalesce(who, 'מישהו') || ' הגיב על ההערה שלך בשוליים' || case when th_title is not null then ' בדיון "' || public.note_plain(th_title, 80) || '"' else '' end
      || ': «' || public.note_plain(new.text, 60) || '»',
    jsonb_build_object('s', po.space_id, 't', po.thread_id, 'p', po.id));
  return new;
end $$;
revoke execute on function public.notes_on_margin_reply() from public, anon, authenticated;
