-- undoes update-78.sql: the search of update-62, the exact phrase only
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
