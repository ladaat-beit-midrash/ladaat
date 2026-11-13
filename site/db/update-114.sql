-- לדעת · update 114: ״ציטוט נבחר״ after it is approved (13.11.2026, Moshe)
-- Not pushed as an item of its own (the home page card and the mail block of update-99 go): a very light mark on the message itself,
-- a moderate extra weight wherever the site picks or orders discussions, and a list in ״בית המדרש במבט״.
-- 1. thread_has_quote(t): a discussion holds a message the committee approved as ״ציטוט נבחר״ (for the database's own functions).
-- 2. quote_thread_ids(): those discussions, for the ai and related functions (the weekly and monthly summaries, ״דיונים קרובים״).
-- 3. quote_posts(): the approved ones a member may see, newest first: open spaces only, never married-only content, never a removed
--    message. The site uses it for the mark on the message, the weight in ״בשבילך״ and the list in ״בית המדרש במבט״.
-- 4. The weekly mail's ״הדיונים שהיו פעילים השבוע״ (mail_claim): a discussion with an approved quote counts as three messages more.
--    mail_claim belongs to the mail; it is patched in place (its live text, three exact replacements), so nothing else in it changes.
-- Can run twice. Undo: update-114-revert.sql.

create or replace function public.thread_has_quote(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from moderation_queue q join posts p on p.id = q.post_id
                 where q.kind = 'gem' and q.status = 'approved' and p.thread_id = t and p.hidden_at is null and not coalesce(p.deleted, false));
$$;
revoke all on function public.thread_has_quote(uuid) from public, anon, authenticated;

create or replace function public.quote_thread_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select distinct p.thread_id from moderation_queue q join posts p on p.id = q.post_id
  where q.kind = 'gem' and q.status = 'approved' and p.thread_id is not null and p.hidden_at is null and not coalesce(p.deleted, false);
$$;
revoke all on function public.quote_thread_ids() from public, anon, authenticated;
grant execute on function public.quote_thread_ids() to service_role;

create or replace function public.quote_posts() returns table (post_id uuid, thread_id uuid, space_id uuid, space_name text, title text,
  author uuid, author_name text, excerpt text, decided_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.thread_id, p.space_id, s.name, coalesce(t.title, ''), p.author, coalesce(pr.name, ''), left(p.text, 600), q.decided_at
  from moderation_queue q join posts p on p.id = q.post_id join spaces s on s.id = p.space_id
  left join threads t on t.id = p.thread_id left join profiles pr on pr.id = p.author
  where public.is_member() and q.kind = 'gem' and q.status = 'approved'
    and s.is_public and s.deleted_at is null and not coalesce(s.married_only, false)
    and p.hidden_at is null and not coalesce(p.deleted, false) and (t.id is null or t.deleted_at is null)
    and (t.id is null or not exists (select 1 from categories c where c.married_only and c.name = any(coalesce(t.tags, '{}'))))
  order by q.decided_at desc limit 200;
$$;
revoke all on function public.quote_posts() from public, anon;
grant execute on function public.quote_posts() to authenticated;

-- the weekly mail: three exact replacements in mail_claim's live text; when the text is not as expected (the mail changed it), nothing changes
do $$
declare d text; n text;
begin
  d := pg_get_functiondef('public.mail_claim(text, text, uuid)'::regprocedure);
  if position('thread_has_quote' in d) > 0 then return; end if;   -- already patched
  n := replace(d, $r$jsonb_build_object('t', t.id, 'title', t.title, 'n', count(*)) as h$r$,
                  $r$jsonb_build_object('t', t.id, 'title', t.title, 'n', count(*), 'w', count(*) + case when public.thread_has_quote(t.id) then 3 else 0 end) as h$r$);
  n := replace(n, $r$jsonb_agg(h order by (h->>'n')::int desc)$r$, $r$jsonb_agg(h order by (h->>'w')::int desc)$r$);
  n := replace(n, $r$group by t.id, t.title order by count(*) desc limit 3$r$,
                  $r$group by t.id, t.title order by count(*) + case when public.thread_has_quote(t.id) then 3 else 0 end desc limit 3$r$);
  if n <> d and (length(n) - length(d)) > 100 then execute n; else raise notice 'mail_claim not as expected: left as it is'; end if;
end $$;

select 'עדכון 114 הותקן' as status;
