-- לדעת · update 116 (revert): נוסח הסירוב בפונקציות ועדת רוח האתר (13.11.2026)
-- משה ביקש שהמילה ״פיקוח״ לא תופיע. הנוסח מגיע לחבר רק אם הוסר מהוועדה בזמן שהמסך פתוח אצלו.
-- נוצר מההגדרות שב-update-99 (pg_get_functiondef באתר הניסיון; אף עדכון אחר לא שינה אותן); רק המשפט הזה שונה. ההרשאות נשמרות (create or replace).

CREATE OR REPLACE FUNCTION public.guard_committee_list()
 RETURNS TABLE(member_id uuid, name text, added_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_guard() then raise exception 'רק הנהלת בית המדרש וועדת הפיקוח'; end if;
  return query select g.member_id, p.name, g.added_at from guard_committee g join profiles p on p.id = g.member_id where p.removed_at is null order by g.added_at;
end $function$;

CREATE OR REPLACE FUNCTION public.guard_decide(p_id bigint, p_action text, p_note text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare q moderation_queue; p posts; words text; st text;
begin
  if not public.is_guard() then raise exception 'רק הנהלת בית המדרש וועדת הפיקוח'; end if;
  select * into q from moderation_queue where id = p_id for update;
  if q.id is null then raise exception 'הפריט לא נמצא'; end if;
  if q.status <> 'open' then raise exception 'כבר הוחלט על הפריט הזה'; end if;
  if not public.guard_sees(q.post_id, q.thread_id) then raise exception 'הפריט לא נמצא'; end if;
  select * into p from posts where id = q.post_id;
  if p_action = 'delete' then
    if p.id is null then raise exception 'אין הודעה למחוק'; end if;
    update posts set hidden_at = now(), hidden_by = auth.uid() where id = p.id and hidden_at is null;
    st := 'deleted';
  elsif p_action in ('note_ai', 'note_admin') then
    if p.id is null or p.author is null then raise exception 'אין למי לשלוח הערה'; end if;
    words := btrim(coalesce(p_note, ''));
    if length(words) < 4 or length(words) > 600 then raise exception 'ההערה ריקה או ארוכה מדי'; end if;
    words := case when p_action = 'note_ai' then '✦ עוזר AI: קוד אתי · ' || words || ' · התוכן נוצר על ידי AI'
                  else 'הערה מהנהלת בית המדרש: ' || words end;
    -- in the AI's name or the management's: never under the name of the committee member who sent it
    insert into notifications (to_member, kind, text, target, from_member)
    values (p.author, 'guard', words, jsonb_strip_nulls(jsonb_build_object('s', p.space_id, 't', p.thread_id, 'p', p.id)), null);
    st := case when p_action = 'note_ai' then 'noted_ai' else 'noted_admin' end;
  elsif p_action = 'ignore' then st := 'ignored';
  elsif p_action = 'seen' then st := 'seen';
  elsif p_action = 'approve' and q.kind = 'gem' then st := 'approved';
  elsif p_action = 'reject' and q.kind = 'gem' then st := 'rejected';
  else raise exception 'פעולה לא מוכרת';
  end if;
  update moderation_queue set status = st, decided_by = auth.uid(), decided_at = now(), sent_note = words where id = p_id;
  return st;
end $function$;

CREATE OR REPLACE FUNCTION public.guard_queue(p_status text DEFAULT 'open'::text, p_lim integer DEFAULT 100)
 RETURNS TABLE(id bigint, kind text, level smallint, category text, quote text, why text, action text, note text, confidence real, truth smallint, model text, status text, created_at timestamp with time zone, decided_at timestamp with time zone, decided_name text, reported_name text, sent_note text, post_id uuid, post_text text, post_at timestamp with time zone, author uuid, author_name text, space_id uuid, space_name text, thread_id uuid, thread_title text, hidden boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_guard() then raise exception 'רק הנהלת בית המדרש וועדת הפיקוח'; end if;
  return query
  select q.id, q.kind, q.level, q.category, q.quote, q.why, q.action, q.note, q.confidence, q.truth, q.model, q.status, q.created_at, q.decided_at,
    dp.name, rp.name, q.sent_note,
    p.id, left(p.text, 1500), p.created_at, p.author, ap.name, coalesce(p.space_id, th.space_id), sp.name, coalesce(q.thread_id, p.thread_id), th.title, p.hidden_at is not null
  from moderation_queue q
  left join posts p on p.id = q.post_id
  left join threads th on th.id = coalesce(q.thread_id, p.thread_id)
  left join spaces sp on sp.id = coalesce(p.space_id, th.space_id)
  left join profiles ap on ap.id = p.author
  left join profiles dp on dp.id = q.decided_by
  left join profiles rp on rp.id = q.reported_by
  where (p_status = 'all' or (p_status = 'open' and q.status = 'open') or (p_status = 'done' and q.status <> 'open'))
    and public.guard_sees(q.post_id, q.thread_id)
  order by (q.status = 'open') desc, q.level desc, q.created_at desc
  limit least(greatest(1, p_lim), 300);
end $function$;

CREATE OR REPLACE FUNCTION public.guard_report(p_post uuid, p_note text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare new_id bigint;
begin
  if not public.is_guard() then raise exception 'רק הנהלת בית המדרש וועדת הפיקוח'; end if;
  if not exists (select 1 from posts where id = p_post) then raise exception 'ההודעה לא נמצאה'; end if;
  insert into moderation_queue (kind, post_id, level, why, reported_by)
  values ('self', p_post, 2, left(btrim(coalesce(p_note, '')), 600), auth.uid()) returning id into new_id;
  return new_id;
end $function$;
