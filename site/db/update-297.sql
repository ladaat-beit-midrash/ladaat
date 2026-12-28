-- update-297 (דגל 28.12.2026, פנייה d75b7322 מיוסי: תשובה בתוך הערת שוליים לא מופיעה בפעמון)
-- עד עכשיו (update-241) רק כותב ההערה קיבל, ורק על התשובה הראשונה. עכשיו כותב ההערה וכל מי שהשיב בה מקבלים הודעה מסוג reply על
-- כל תשובה של אחר. מי שתויג בתשובה מקבל רק את הודעת התיוג. חבר שכבר לא רואה את המקום לא מקבל כלום.
-- privacy: רק מי שרואה את המרחב ואת הדיון (member_sees_space, thread_open_to) מקבל את הכותרת ואת 60 התווים; note_send בודק שוב
-- privacy-review: המנהל, 28.12.2026: אותן שתי בדיקות כמו בתיוג (update-241); הפונקציה security definer וההרשאה נלקחה מ-public, anon ו-authenticated
-- אפשר להריץ פעמיים. ביטול: update-297-revert.sql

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
  -- the note's writer and whoever replied on this note before, on every reply, as with a reply to a message; whoever was tagged just now
  -- already has that notice. The same two checks as a tag, so a member who no longer sees the place gets neither the title nor the words
  for m in select u.id from (select mn.author as id union select r.author from margin_note_replies r where r.note_id = new.note_id) u
           where u.id <> new.author and not (u.id = any(tagged)) loop
    continue when not public.member_sees_space(m.id, po.space_id)
      or (po.thread_id is not null and not public.thread_open_to(po.thread_id, m.id));
    perform public.note_send(m.id, 'reply',
      coalesce(who, 'מישהו') || case when m.id = mn.author then ' הגיב על ההערה שלך בשוליים' else ' הגיב בהערה בשוליים שהשתתפת בה' end
        || case when th_title is not null then ' בדיון "' || public.note_plain(th_title, 80) || '"' else '' end
        || ': «' || public.note_plain(new.text, 60) || '»',
      jsonb_build_object('s', po.space_id, 't', po.thread_id, 'p', po.id));
  end loop;
  return new;
end $$;
revoke execute on function public.notes_on_margin_reply() from public, anon, authenticated;
