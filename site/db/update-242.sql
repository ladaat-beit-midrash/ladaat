-- update-242 (משה 24.11.2026, הביקורת על האתר, פריט 8): ״נציג ה-AI״ נקרא עכשיו ״עוזר AI״ בכל מקום.
-- 1. contact_words: השורה שהשרת כותב בראש פנייה היא עכשיו ״נמסר לעוזר AI…״. גם היא וגם הנוסח הישן (״נמסר לנציג ה-AI…״) לא נכנסות
--    למילים של החבר (למשל ב״תיקנו את מה שדיווחת: ״…״״ של contact_fixed).
-- 2. השם בהגדרות (settings.ai.name), שמופיע מעל ההודעות של עוזר AI: ״עוזר AI״. רק אם השם הוא אחד הנוסחים של ״נציג״; שם אחר שההנהלה
--    בחרה נשאר. בטוח להריץ שוב. ביטול: update-242-revert.sql.
create or replace function public.contact_words(p_text text) returns text language sql immutable as $$
  select btrim(regexp_replace(regexp_replace(regexp_replace(split_part(coalesce(p_text, ''), E'\n\n— פרטים טכניים —', 1),
    '^נמסר (?:לנציג ה-AI|לעוזר AI)[^\n]*\n*', ''), '^\s*הבקשה של [^:\n]*:\s*', ''), '\s+', ' ', 'g'));
$$;

update settings set value = jsonb_set(value, '{name}', '"עוזר AI"')
  where key = 'ai' and coalesce(value ->> 'name', '') in ('נציג AI', 'נציג ה-AI', 'נציג-AI', 'נציג ה־AI', 'נציג');

-- admin_peek: השם של עוזר AI (בלי שינוי אחר מהגדרתו הנוכחית)
CREATE OR REPLACE FUNCTION public.admin_peek(s uuid)
 RETURNS TABLE(post_id uuid, thread_id uuid, thread_title text, author_name text, text text, deleted boolean, created_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_admin() then raise exception 'הנהלת בית המדרש בלבד'; end if;
  insert into admin_log (by_member, text)
    select auth.uid(), 'צפה במרחב הפרטי ״' || coalesce(nullif(sp.name,''), 'שיחה פרטית') || '״' from spaces sp where sp.id = s;
  return query
    select p.id, p.thread_id, t.title, coalesce(pr.name, 'עוזר AI'), p.text, p.deleted, p.created_at
    from posts p left join threads t on t.id = p.thread_id left join profiles pr on pr.id = p.author
    where p.space_id = s order by p.created_at;
end $function$;

-- bridge_claim: השם של עוזר AI (בלי שינוי אחר מהגדרתו הנוכחית)
CREATE OR REPLACE FUNCTION public.bridge_claim(key text)
 RETURNS TABLE(member_id uuid, email text, name text, prev timestamp with time zone, space_id uuid, space_name text, space_kind text, thread_id uuid, thread_title text, token text, posts jsonb)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare room int; r record; n int; cut timestamptz := now() - interval '90 seconds';   -- messages close together become one email
begin
  if not public.bridge_key_ok(key) then raise exception 'bad key'; end if;
  if public.is_quiet() then return; end if;
  perform pg_advisory_xact_lock(hashtext('ladaat-mail'));
  room := 40 - coalesce((select c.n from mail_count c where c.day = (now() at time zone 'Asia/Jerusalem')::date), 0);
  if room <= 0 then return; end if;
  create temp table if not exists pg_temp.bclaim (member_id uuid, email text, name text, prev timestamptz, space_id uuid,
    space_name text, space_kind text, thread_id uuid, thread_title text, posts jsonb) on commit drop;
  truncate pg_temp.bclaim;

  for r in select b.member_id as mid, p.email as em, p.name as nm, b.cursor_at as cur
             from mail_bridge b join profiles p on p.id = b.member_id
            where b.enabled and p.email not like '%.invalid' and b.cursor_at < cut
              and not exists (select 1 from auth.users u where u.id = p.id and u.banned_until > now())
            order by b.cursor_at loop
    insert into pg_temp.bclaim
    select r.mid, r.em, r.nm, r.cur, po.space_id, max(sp.name), max(sp.kind), po.thread_id, max(t.title),
           jsonb_agg(jsonb_build_object('by', coalesce(a.name, 'עוזר AI'), 'text', po.text, 'at', po.created_at) order by po.created_at)
      from posts po join spaces sp on sp.id = po.space_id
      left join threads t on t.id = po.thread_id left join profiles a on a.id = po.author
     where po.created_at > r.cur and po.created_at <= cut
       and po.author is distinct from r.mid
       and not po.deleted and po.hidden_at is null and btrim(po.text) <> ''
       and sp.deleted_at is null and (t.id is null or t.deleted_at is null)
       and public.bridge_sees(r.mid, po.space_id)
       and (po.thread_id is null or public.thread_open_to(po.thread_id, r.mid))   -- closed tags (update 33)
     group by po.space_id, po.thread_id;
    get diagnostics n = row_count;
    if n > room then delete from pg_temp.bclaim c where c.member_id = r.mid; continue; end if;   -- not today; his cursor stays
    room := room - n;
    update mail_bridge b set cursor_at = cut where b.member_id = r.mid;
  end loop;

  insert into bridge_tokens (token, member_id, space_id, thread_id)
    select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), c.member_id, c.space_id, c.thread_id from pg_temp.bclaim c
  on conflict (member_id, space_id, tkey) do nothing;
  insert into mail_count (day, n) select (now() at time zone 'Asia/Jerusalem')::date, count(*) from pg_temp.bclaim having count(*) > 0
    on conflict (day) do update set n = mail_count.n + excluded.n;

  return query select c.member_id, c.email, c.name, c.prev, c.space_id, c.space_name, c.space_kind, c.thread_id, c.thread_title, t.token, c.posts
    from pg_temp.bclaim c join bridge_tokens t on t.member_id = c.member_id and t.space_id = c.space_id
     and t.tkey = coalesce(c.thread_id, '00000000-0000-0000-0000-000000000000'::uuid);
end $function$;

select 'עדכון 242 הותקן: עוזר AI במקום נציג ה-AI' as status;
