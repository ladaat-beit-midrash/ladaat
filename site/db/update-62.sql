-- update-62: phase 2b step 4, search and unread counts on the server. Undo with update-62-revert.sql.
-- Both functions run with the caller's own rights (security invoker): the rows they see pass the same reading rules as everywhere,
-- so a private place, a closed tag and married-only content never reach a member who may not see them, in a result or in a count.
-- The site keeps working without this file: with config.js serverSearch it asks these, and without them it counts and searches as before.

-- search over the whole history, not only what the page holds. Hebrew has no built-in stemmer, so the index is by three-letter pieces
-- (pg_trgm), which also serves a search for part of a word
create extension if not exists pg_trgm with schema extensions;
create index if not exists posts_text_trgm on public.posts using gin (text extensions.gin_trgm_ops);

-- messages holding the words, newest first, page by page (before: the time of the last one shown). At least two letters.
create or replace function public.search_posts(q text, before timestamptz default null, lim int default 50) returns setof public.posts
language sql stable security invoker as $$
  select p.* from public.posts p
  where length(btrim(coalesce(q, ''))) >= 2
    and p.text ilike '%' || replace(replace(replace(btrim(q), '\', '\\'), '%', '\%'), '_', '\_') || '%'
    and not coalesce(p.deleted, false)
    and (before is null or p.created_at < before)
  order by p.created_at desc, p.id desc
  limit least(greatest(coalesce(lim, 50), 1), 200)
$$;
revoke execute on function public.search_posts(text, timestamptz, int) from public, anon;
grant execute on function public.search_posts(text, timestamptz, int) to authenticated;

-- what is unread, as the page counts it (kikar.html countNew): others' messages after the member's read mark, per discussion ("t:<id>")
-- and per chat ("s:<id>"); and "me": how many messages the member wrote (the signature suggestion). Reads only what the member may see.
create or replace function public.unread_counts() returns table (k text, n int)
language sql stable security invoker as $$
  select 't:' || p.thread_id, count(*)::int from public.posts p
    left join public.reads r on r.member_id = auth.uid() and r.key = 't:' || p.thread_id
  where p.thread_id is not null and p.author is distinct from auth.uid() and p.created_at > coalesce(r.read_at, '-infinity')
  group by p.thread_id
  union all
  select 's:' || p.space_id, count(*)::int from public.posts p
    join public.spaces s on s.id = p.space_id and s.kind = 'chat'
    left join public.reads r on r.member_id = auth.uid() and r.key = 's:' || p.space_id
  where p.thread_id is null and p.author is distinct from auth.uid() and p.created_at > coalesce(r.read_at, '-infinity')
  group by p.space_id
  union all
  select 'me', count(*)::int from public.posts p where p.author = auth.uid()
$$;
revoke execute on function public.unread_counts() from public, anon;
grant execute on function public.unread_counts() to authenticated;
