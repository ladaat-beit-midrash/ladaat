-- update-78: search over all the history finds a message holding every word of the query, in any order (it found only the exact phrase).
-- Undo with update-78-revert.sql (back to update-62's search). Still with the caller's own rights: nothing a member may not see.
-- Each word is searched through the same three-letter index (pg_trgm, update-62); a word of one letter is left out, as on the page.
create or replace function public.search_posts(q text, before timestamptz default null, lim int default 50) returns setof public.posts
language sql stable security invoker as $$
  with words as (
    select replace(replace(replace(w, '\', '\\'), '%', '\%'), '_', '\_') w
    from unnest(regexp_split_to_array(btrim(coalesce(q, '')), '\s+')) w where length(w) >= 2
  )
  select p.* from public.posts p
  where exists (select 1 from words)
    and not exists (select 1 from words where p.text not ilike '%' || words.w || '%')
    and not coalesce(p.deleted, false)
    and (before is null or p.created_at < before)
  order by p.created_at desc, p.id desc
  limit least(greatest(coalesce(lim, 50), 1), 200)
$$;
revoke execute on function public.search_posts(text, timestamptz, int) from public, anon;
grant execute on function public.search_posts(text, timestamptz, int) to authenticated;
