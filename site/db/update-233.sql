-- update-233 (משה 23.11.2026, כלל קבוע): ״אחרי שבאג מתוקן אחרי דיווח של חבר… בצ'אט עם עוזר AI יופיע תשובה. וחוץ מזה בהתראות: שורה של התראה
-- ׳תוקן׳, ויש שם קישור להודעה של עוזר AI בצ'אט.״
-- contact_fixed(contact_id, note): רק ההנהלה (is_admin) או השרת (service_role / postgres, בכלי משרד\מנהל\תוקן.sql). פעם אחת לכל פנייה (fixed_at):
--   1. הפנייה ״טופלה״ (done), והמשפט נשמר כתשובה לחבר (reply). כך הפעמון הרגיל של update-107 לא נשלח בנוסף.
--   2. הודעה של עוזר AI (by_ai) בצ'אט ״עוזר AI״ של החבר שדיווח (ai_room_of; אם אין, נפתח): ״תיקנו את מה שדיווחת: ״<תחילת הדיווח>״.
--      <המשפט>. תודה, הדיווח שלך עזר.״
--   3. התראה עדינה, מסוג 'fixed': ״התקלה שדיווחת תוקנה״. לחיצה עליה פותחת את ההודעה הזו בצ'אט (target: s, p).
-- גם פניות מהדגל וגם פניות מצ'אט עוזר AI (שתיהן ב-contacts). ״לדעת את השם״ לא מקבל, כי זה חשבון הבדיקה. פנייה שנסגרת כ״לא באג״
-- נסגרת בדרך הרגילה (contact_reply או ״סימון כטופלה״), ולא כאן.
-- בטוח להריץ שוב. ביטול: update-233-revert.sql.
alter table public.contacts add column if not exists fixed_at timestamptz;
alter table public.contacts add column if not exists fixed_post uuid;

create or replace function public.contact_fixed(p_id uuid, p_note text) returns uuid
language plpgsql security definer set search_path = public as $$
declare c record; w text; note text; sid uuid; pid uuid;
begin
  -- (not current_user: in a security definer function it is always the owner. session_user is "authenticator" for every call through the
  -- API, and "postgres" only in the SQL editor, where the manager runs משרד\מנהל\תוקן.sql)
  if not (session_user = 'postgres' or coalesce(auth.role(), '') = 'service_role'
          or exists (select 1 from profiles where id = auth.uid() and is_admin and removed_at is null)) then
    raise exception 'הנהלת בית המדרש בלבד' using errcode = '42501';
  end if;
  select * into c from contacts where id = p_id;
  if c.id is null then raise exception 'הפנייה לא נמצאה'; end if;
  if c.fixed_at is not null then return c.fixed_post; end if;   -- once for a contact
  note := btrim(coalesce(p_note, ''));
  if note <> '' and note !~ '[.!?״"]$' then note := note || '.'; end if;
  w := public.contact_words(coalesce(nullif(c.text, ''), c.subject));
  if w = '' then w := btrim(coalesce(c.subject, '')); end if;
  if char_length(w) > 60 then w := left(w, 60) || '…'; end if;
  update contacts set reply = coalesce(nullif(note, ''), 'תוקן'), reply_at = now(), fixed_at = now() where id = p_id;
  update contacts set status = 'done', handled_at = coalesce(handled_at, now()), handled_by = coalesce(handled_by, auth.uid()) where id = p_id;
  if c.created_by is null or c.created_by = '50d832e4-4cbe-47dd-9482-544e40d8c7e4' then return null; end if;   -- a visitor, or the test account
  sid := public.ai_room_of(c.created_by);
  insert into posts (space_id, author, by_ai, asked_by, text)
    values (sid, null, true, c.created_by, 'תיקנו את מה שדיווחת: ״' || w || '״.' || case when note <> '' then ' ' || note else '' end || ' תודה, הדיווח שלך עזר.')
    returning id into pid;
  update contacts set fixed_post = pid where id = p_id;
  insert into notifications (to_member, kind, text, target, from_member)
    values (c.created_by, 'fixed', 'התקלה שדיווחת תוקנה', jsonb_build_object('s', sid, 'p', pid), auth.uid());
  return pid;
end $$;
revoke all on function public.contact_fixed(uuid, text) from public, anon;
grant execute on function public.contact_fixed(uuid, text) to authenticated, service_role;
select 'עדכון 233 הותקן: תוקן, בצ''אט עוזר AI ובהתראה' as status;
