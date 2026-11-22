-- update-226 (דוח האבטחה, 23.11.2026): open_q_candidates לא שולח למודל הודעות שההנהלה הסתירה (hidden_at). ״שאלות פתוחות״ (update-218)
-- קרא כל הודעה שלא נמחקה, גם הודעה שהוסתרה, ושלח אותה ל-Gemini. עכשיו רק הודעות שלא נמחקו ולא הוסתרו, גם בספירה וגם בטקסט.
-- שאר הפונקציה כמו שהיא. בטוח להריץ שוב. ביטול: update-226-revert.sql (הפונקציה כמו ב-update-218).
CREATE OR REPLACE FUNCTION public.open_q_candidates(key text, p_lim integer DEFAULT 12)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r jsonb;
begin
  if not public.guard_key_ok(key) then raise exception 'bad key' using errcode = '42501'; end if;
  with open_threads as (
    select t.id, t.title from threads t join spaces sp on sp.id = t.space_id
    where sp.kind = 'forum' and sp.is_public and not sp.fixed and not coalesce(sp.married_only, false) and sp.circle is null and sp.deleted_at is null
      and t.deleted_at is null and t.kind = 'thread' and not t.pinned
      and not exists (select 1 from categories c where c.name = any(coalesce(t.tags, '{}')) and (c.restricted or c.married_only))
  ), stats as (
    select o.id, o.title,
      count(*) as n,
      count(distinct p.author) as writers,
      count(distinct p.author) filter (where p.created_at >= now() - interval '7 days') as recent,
      max(p.created_at) as last_at
    from open_threads o join posts p on p.thread_id = o.id
    where not p.deleted and p.hidden_at is null and not p.by_ai and p.author is not null
    group by o.id, o.title
  ), due as (
    select s.* from stats s left join open_questions q on q.thread_id = s.id
    where s.writers >= 5 and s.recent >= 2 and (q.thread_id is null or s.n > q.posts_seen)
    order by s.last_at desc limit greatest(1, least(coalesce(p_lim, 12), 40))
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'title', d.title, 'n', d.n,
    'posts', (select jsonb_agg(x order by x->>'at') from (
      select jsonb_build_object('author', p.author, 'text', left(p.text, 700), 'at', p.created_at) x
      from posts p where p.thread_id = d.id and not p.deleted and p.hidden_at is null and not p.by_ai and p.author is not null
      order by p.created_at desc limit 40) z)) order by d.last_at desc), '[]') into r
  from due d;
  return r;
end $function$

;
select 'עדכון 226 הותקן: open_q_candidates בלי הודעות מוסתרות' as status;
