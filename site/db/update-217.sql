-- update-217 (בדיקות, 21.11; יוסי 85abb127): סימון שהוסר מוחק את ההתראה שלו.
-- זה אותו טריגר כמו בחלק 2 של update-216, בקובץ משלו, למקרה ש-216 רץ בחי לפני שהחלק הזה נוסף אליו (4d431cf). אפשר להריץ אותו שוב בלי נזק.
-- ביטול: update-217-revert.sql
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

-- 2 (משה דרך המנהל, 21.11; הבקשה של יוסי 35fef338): ״ציטוט נבחר״ מודיע לכותב.
-- כשהוועדה מאשרת פנינה (moderation_queue, kind 'gem', status 'approved'), כותב ההודעה מקבל בפעמון הודעה שקטה עם קישור להודעה.
-- ההודעה בלי from_member, כמו כל הודעה של הוועדה (update-99), כדי שלא יופיע מי מחברי הוועדה בחר.
-- הסוג הוא follow ולא like, כי הפעמון מאחד התראות like של אותה הודעה לשורה אחת. רק פעם אחת לכל פנינה, ולא להודעה של נציג ה-AI.
create or replace function public.notes_on_gem() returns trigger
language plpgsql security definer set search_path = public as $$
declare p record; th_title text; tgt jsonb;
begin
  if new.kind <> 'gem' or new.status <> 'approved' or old.status is not distinct from 'approved' then return new; end if;
  select id, author, space_id, thread_id, coalesce(by_ai, false) by_ai into p from posts where id = new.post_id and hidden_at is null and not coalesce(deleted, false);
  if p.id is null or p.author is null or p.by_ai then return new; end if;
  if p.thread_id is not null then select title into th_title from threads where id = p.thread_id; end if;
  tgt := jsonb_strip_nulls(jsonb_build_object('s', p.space_id, 't', p.thread_id, 'p', p.id));
  if not public.note_visible_to(p.author, tgt) then return new; end if;
  insert into notifications (to_member, kind, text, target, from_member)
  values (p.author, 'follow', 'ההודעה שלך נבחרה ל״ציטוט נבחר״' || case when th_title is not null then ' בדיון "' || public.note_plain(th_title, 80) || '"' else '' end, tgt, null);
  return new;
end $$;
revoke execute on function public.notes_on_gem() from public, anon, authenticated;
drop trigger if exists notes_on_gem on public.moderation_queue;
create trigger notes_on_gem after update of status on public.moderation_queue for each row execute function public.notes_on_gem();
