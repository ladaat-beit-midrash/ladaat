-- update-81-revert: search back to update-78 (every word as written, no shorter forms without the joining letters).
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
