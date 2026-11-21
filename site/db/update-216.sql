-- update-216 (בדיקות, 21.11.2026; הדיווח של יוסי af43149c): הערה בשוליים על הודעה מודיעה לכותב ההודעה בפעמון.
-- עד עכשיו notes_on_margin_note (update-122) הודיע רק למי שתויג ב-@ בהערה. מי שכתב את ההודעה לא ידע שהעירו עליה.
-- עכשיו גם כותב ההודעה מקבל הודעה, מסוג reply, כמו תשובה אליו. הוא לא מקבל אותה כשהוא עצמו כתב את ההערה, כשההודעה של נציג ה-AI,
-- או כשהוא כבר תויג באותה הערה (אז הוא מקבל רק את הודעת התיוג).
-- הפרטיות לא משתנה: note_send שולח רק למי שרואה את המקום (note_visible_to), כולל מקומות לנשואים.
-- ביטול: update-216-revert.sql

create or replace function public.notes_on_margin_note() returns trigger
language plpgsql security definer set search_path = public as $$
declare who text; po record; th_title text; flat text; m record; n int := 0; tagged uuid[] := '{}';
begin
  if auth.uid() is null then return new; end if;
  select p.id, p.space_id, p.thread_id, p.author, coalesce(p.by_ai, false) by_ai into po from posts p where p.id = new.post_id;
  if po.id is null then return new; end if;
  select name into who from profiles where id = new.author;
  if po.thread_id is not null then select title into th_title from threads where id = po.thread_id; end if;
  if position('@' in new.text) > 0 then
    flat := regexp_replace(new.text, '\s+', ' ', 'g');
    -- the longest names first, so "@משה כהן" does not also tag "@משה"
    for m in select pr.id, btrim(regexp_replace(pr.name, '\s+', ' ', 'g')) nm from profiles pr
             where pr.id <> new.author and btrim(coalesce(pr.name, '')) <> '' order by length(pr.name) desc loop
      if position('@' || m.nm in flat) > 0 then
        flat := replace(flat, '@' || m.nm, '');
        perform public.note_send(m.id, 'tag',
          coalesce(who, 'מישהו') || ' תייג אותך בהערה בשוליים' || case when th_title is not null then ' בדיון "' || public.note_plain(th_title, 80) || '"' else '' end,
          jsonb_build_object('s', po.space_id, 't', po.thread_id, 'p', po.id));
        tagged := tagged || m.id;
        n := n + 1; exit when n >= 10;
      end if;
    end loop;
  end if;
  -- the writer of the message: a note was written on his words
  if po.author is not null and po.author <> new.author and not po.by_ai and not (po.author = any(tagged)) then
    perform public.note_send(po.author, 'reply',
      coalesce(who, 'מישהו') || ' כתב הערה בשוליים על ההודעה שלך' || case when th_title is not null then ' בדיון "' || public.note_plain(th_title, 80) || '"' else '' end
        || ': «' || public.note_plain(new.text, 60) || '»',
      jsonb_build_object('s', po.space_id, 't', po.thread_id, 'p', po.id));
  end if;
  return new;
end $$;
revoke execute on function public.notes_on_margin_note() from public, anon, authenticated;

-- 2 (המנהל, 21.11; הדיווח של יוסי 85abb127): סימון שהוסר מוחק את ההתראה שלו.
-- בחי, אברהם ברוורמן סימן הודעה של יוסי והוריד את הסימון. ההתראה נשארה, והפעמון כתב ״אברהם ברוורמן ועוד אחד סימנו״, אבל בהודעה עצמה
-- נשאר רק הסימון של שלום גיאת. עכשיו הסרת סימון מוחקת את התראת ה-like של אותו חבר על אותה הודעה, ורק של אותו סוג סימון.
-- סימון אחר שלו על אותה הודעה נשאר עם ההתראה שלו. מחיקת ההתראה נרשמת דרך note_deleted, ולכן היא יורדת גם מדף פתוח.
create or replace function public.notes_on_reaction_gone() returns trigger
language plpgsql security definer set search_path = public as $$
declare po record; label text;
begin
  select p.author, sp.kind as space_kind into po from posts p join spaces sp on sp.id = p.space_id where p.id = old.post_id;
  if po.author is null or po.author = old.member_id then return old; end if;
  -- the same names notes_on_reaction writes
  label := case old.emoji when '👍' then 'לייק' when '💪' then 'בריונות' when '🙏' then 'יישר כח' when '💡' then 'חידוש' when '❤️' then 'מסכים'
    when '😮' then case when po.space_kind = 'chat' then 'וואו' else 'צריך עיון' end when '😊' then 'חיוך' when '😢' then 'עצוב' when '🤝' then 'ישר-כוח' else 'לייק' end;
  delete from notifications n
   where n.to_member = po.author and n.kind = 'like' and n.from_member = old.member_id
     and n.target->>'p' = old.post_id::text
     and position(' סימן ״' || label || '״ ' in n.text) > 0;
  return old;
end $$;
revoke execute on function public.notes_on_reaction_gone() from public, anon, authenticated;
drop trigger if exists notes_on_reaction_gone on public.reactions;
create trigger notes_on_reaction_gone after delete on public.reactions for each row execute function public.notes_on_reaction_gone();
