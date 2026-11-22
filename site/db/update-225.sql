-- update-225 (משה 23.11.2026, כלל קבוע): כל פנייה להנהלה וכל דיווח על תקלה מקבלים עדכון לחבר אחרי הטיפול, בצ'אט ״עוזר AI״ הפרטי שלו,
-- בשם עוזר AI. פנייה לא מובנת: עוזר AI שואל את החבר שם, ותשובתו מצטרפת לפנייה, שחוזרת להנהלה.
-- 1. contacts: reply / reply_at (התשובה לחבר), ask / ask_at / ask_space (השאלה לחבר ובאיזה צ'אט), answer / answer_at / answer_post (מה שענה).
--    status 'waiting': מחכה לתשובת החבר. כשהיא מגיעה, הפנייה חוזרת ל-'new' (ומשם ל״בדיקת האתר״ של המנהל).
-- 2. ai_room_of(member): הצ'אט הפרטי של החבר עם עוזר AI (צ'אט שהוא החבר היחיד בו), ואם אין, נוצר כזה, ״עוזר AI״.
-- 3. contact_reply(id, reply): ההנהלה בלבד (is_admin). שומר את התשובה, מסמן ״טופלה״, וכותב לחבר בצ'אט:
--    ״עדכון על מה שכתבת: «…תחילת הפנייה…» — <התשובה>״. כשיש תשובה, הוא מחליף את ההתראה בפעמון של update-107, כדי שלא יהיו שתיים.
-- 4. contact_ask(id, question): ההנהלה בלבד. כותב לחבר בצ'אט ״שאלה על מה שכתבת: «…» — <השאלה>״, והפנייה מחכה לו ('waiting').
-- 5. contact_answer_catch: ההודעה הבאה של החבר באותו צ'אט, אחרי שאלה כזו, מצטרפת לפנייה (answer), והפנייה חוזרת ל-'new'.
-- 6. contact_ask_thin: פנייה חדשה עם מעט מאוד מילים של החבר (פחות מ-4 מילים או פחות מ-25 אותיות; לא דיווח מהדגל, שיש בו המקום
--    והצילום) מקבלת מיד, בחינם, בלי מודל: ״כדי שנוכל לטפל, אפשר לכתוב מה קרה ואיפה? צילום מסך יעזור.״ (משה 23.11: כל החלק האוטומטי
--    חינמי, בלי Claude ובלי קרדיטים; כאן אין מודל בכלל: הזיהוי לפי מספר המילים, והשאלה קבועה)
-- פרטיות: ההודעות רק בצ'אט הפרטי של החבר עם עוזר AI. בטוח להריץ שוב. ביטול: update-225-revert.sql.

alter table public.contacts add column if not exists reply text;
alter table public.contacts add column if not exists reply_at timestamptz;
alter table public.contacts add column if not exists ask text;
alter table public.contacts add column if not exists ask_at timestamptz;
alter table public.contacts add column if not exists ask_space uuid;
alter table public.contacts add column if not exists answer text;
alter table public.contacts add column if not exists answer_at timestamptz;
alter table public.contacts add column if not exists answer_post uuid;
alter table public.contacts drop constraint if exists contacts_status_check;
alter table public.contacts add constraint contacts_status_check check (status = any (array['new', 'done', 'waiting']));
create index if not exists contacts_asking on public.contacts (created_by, ask_space) where ask_at is not null and answer is null;

-- the member's own words in a contact: without the representative's line ("נמסר לנציג ה-AI…"), the "הבקשה של …:" mark, and the flag's
-- technical part
create or replace function public.contact_words(p_text text) returns text language sql immutable as $$
  select btrim(regexp_replace(regexp_replace(regexp_replace(split_part(coalesce(p_text, ''), E'\n\n— פרטים טכניים —', 1),
    '^נמסר לנציג ה-AI[^\n]*\n*', ''), '^\s*הבקשה של [^:\n]*:\s*', ''), '\s+', ' ', 'g'));
$$;

-- the member's chat with the representative: the one where he is the only member; none, a new one
create or replace function public.ai_room_of(p_member uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare sid uuid;
begin
  select s.id into sid from spaces s
    where s.kind = 'chat' and not s.is_public and not s.fixed and s.deleted_at is null
      and exists (select 1 from space_members m where m.space_id = s.id and m.member_id = p_member)
      and (select count(*) from space_members m where m.space_id = s.id) = 1
    order by (s.name = 'עוזר AI') desc, s.created_at limit 1;
  if sid is null then
    insert into spaces (kind, is_public, name, owner) values ('chat', false, 'עוזר AI', p_member) returning id into sid;
    insert into space_members (space_id, member_id) values (sid, p_member);
  end if;
  return sid;
end $$;

-- one message from the representative to the member, about his contact
create or replace function public.contact_say(p_contact uuid, p_lead text, p_text text, p_by uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare c record; w text; sid uuid; pid uuid;
begin
  select * into c from contacts where id = p_contact;
  if c.id is null or c.created_by is null then return null; end if;
  w := public.contact_words(coalesce(nullif(c.text, ''), c.subject));
  if w = '' then w := btrim(coalesce(c.subject, '')); end if;
  if char_length(w) > 60 then w := left(w, 60) || '…'; end if;
  sid := public.ai_room_of(c.created_by);
  insert into posts (space_id, author, by_ai, asked_by, text)
    values (sid, null, true, coalesce(p_by, c.created_by), p_lead || ' «' || w || '» — ' || btrim(p_text))
    returning id into pid;
  return pid;
end $$;

-- the management answers and marks it handled: the update goes to the member's chat (and the bell of update-107 stays quiet)
create or replace function public.contact_reply(p_id uuid, p_reply text) returns uuid
language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  if not exists (select 1 from profiles where id = auth.uid() and is_admin and removed_at is null) then raise exception 'הנהלת בית המדרש בלבד' using errcode = '42501'; end if;
  if btrim(coalesce(p_reply, '')) = '' then raise exception 'אין תשובה'; end if;
  update contacts set reply = btrim(p_reply), reply_at = now() where id = p_id;
  update contacts set status = 'done', handled_at = coalesce(handled_at, now()), handled_by = coalesce(handled_by, auth.uid()) where id = p_id;
  pid := public.contact_say(p_id, 'עדכון על מה שכתבת:', p_reply, auth.uid());
  return pid;
end $$;

-- the management asks the member what he meant: the contact waits for his answer
create or replace function public.contact_ask(p_id uuid, p_question text) returns uuid
language plpgsql security definer set search_path = public as $$
declare pid uuid; c record;
begin
  if not exists (select 1 from profiles where id = auth.uid() and is_admin and removed_at is null) then raise exception 'הנהלת בית המדרש בלבד' using errcode = '42501'; end if;
  if btrim(coalesce(p_question, '')) = '' then raise exception 'אין שאלה'; end if;
  select * into c from contacts where id = p_id;
  if c.created_by is null then raise exception 'לפנייה אין כותב'; end if;
  pid := public.contact_say(p_id, 'שאלה על מה שכתבת:', p_question, auth.uid());
  update contacts set ask = btrim(p_question), ask_at = now(), ask_space = public.ai_room_of(c.created_by), answer = null, answer_at = null, answer_post = null, status = 'waiting'
    where id = p_id;
  return pid;
end $$;

-- the member's next message in that chat is his answer: it joins the contact, which goes back to the management
create or replace function public.contact_answer_catch() returns trigger
language plpgsql security definer set search_path = public as $$
declare cid uuid;
begin
  if new.author is null or new.by_ai then return new; end if;
  select id into cid from contacts
    where created_by = new.author and ask_space = new.space_id and ask_at is not null and answer is null and ask_at <= new.created_at
    order by ask_at desc limit 1;
  if cid is null then return new; end if;
  update contacts set answer = left(coalesce(nullif(btrim(new.text), ''), '(בלי מילים, אולי קובץ או הקלטה)'), 4000), answer_at = now(), answer_post = new.id, status = 'new'
    where id = cid;
  return new;
end $$;
drop trigger if exists contact_answer_catch on public.posts;
create trigger contact_answer_catch after insert on public.posts for each row execute function public.contact_answer_catch();

-- a new contact with very few words of the member's: the representative asks at once, free, with no model
create or replace function public.contact_ask_thin() returns trigger
language plpgsql security definer set search_path = public as $$
declare w text; q text := 'כדי שנוכל לטפל, אפשר לכתוב מה קרה ואיפה? צילום מסך יעזור.';
begin
  if new.created_by is null or position('— פרטים טכניים —' in coalesce(new.text, '')) > 0 then return null; end if;
  w := public.contact_words(coalesce(nullif(new.text, ''), new.subject));
  if char_length(w) >= 25 and array_length(regexp_split_to_array(w, '\s+'), 1) >= 4 then return null; end if;
  perform public.contact_say(new.id, 'שאלה על מה שכתבת:', q, new.created_by);
  update contacts set ask = q, ask_at = now(), ask_space = public.ai_room_of(new.created_by), status = 'waiting' where id = new.id;
  return null;
end $$;
drop trigger if exists contact_ask_thin on public.contacts;
create trigger contact_ask_thin after insert on public.contacts for each row execute function public.contact_ask_thin();

-- update-107's bell: not when the member got a written answer in his chat (one update, not two)
create or replace function public.contact_done_note() returns trigger
language plpgsql security definer set search_path = public as $$
declare words text;
begin
  if new.status is distinct from 'done' or old.status is not distinct from 'done' then return new; end if;
  if new.handled_at is null then new.handled_at := now(); end if;
  if new.handled_by is null then new.handled_by := auth.uid(); end if;
  if new.created_by is not distinct from auth.uid() then return new; end if;
  if new.reply is not null and new.reply_at is not null then return new; end if;   -- update-225: the answer went to his chat
  words := btrim(regexp_replace(coalesce(nullif(btrim(new.subject), ''), new.text, ''), '\s+', ' ', 'g'));
  if char_length(words) > 60 then words := left(words, 60) || '…'; end if;
  insert into public.notifications (to_member, kind, text, target, from_member)
  values (new.created_by, 'admin', 'הדיווח שלך טופל: ' || words, jsonb_build_object('ct', new.id), auth.uid());
  return new;
end $$;

revoke all on function public.contact_words(text) from public, anon;
revoke all on function public.ai_room_of(uuid) from public, anon, authenticated;
revoke all on function public.contact_say(uuid, text, text, uuid) from public, anon, authenticated;
revoke all on function public.contact_answer_catch() from public, anon, authenticated;
revoke all on function public.contact_ask_thin() from public, anon, authenticated;
revoke all on function public.contact_reply(uuid, text) from public, anon;
revoke all on function public.contact_ask(uuid, text) from public, anon;
grant execute on function public.contact_reply(uuid, text) to authenticated;
grant execute on function public.contact_ask(uuid, text) to authenticated;
grant execute on function public.ai_room_of(uuid), public.contact_say(uuid, text, text, uuid) to service_role;

select 'עדכון 225 הותקן: עדכון לחבר ושאלה לחבר בצ''אט ״עוזר AI״' as status;
