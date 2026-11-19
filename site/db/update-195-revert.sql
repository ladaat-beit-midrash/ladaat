-- undo update-195: the search back to the message text only (as update-88), and the file texts removed
-- (they are only a copy taken from the files, made again by the members' browsers if 195 comes back)
create or replace function public.search_posts(q text, before timestamptz default null, lim int default 50) returns setof public.posts
language sql stable security invoker as $$
  with words as (
    select n, w from unnest(regexp_split_to_array(btrim(left(coalesce(q, ''), 200)), '\s+')) with ordinality as x(w, n) where length(w) >= 2 and n <= 8
  ),
  -- each word as written, and the same word with one, two or three joining letters taken off its front
  forms as (
    select n, w f from words
    union
    select n, substr(w, k + 1) from words, generate_series(1, 3) k
    where length(w) - k >= 3 and substr(w, 1, k) ~ '^[והבכלמש]+$'
  ),
  safe as (select n, replace(replace(replace(f, '\', '\\'), '%', '\%'), '_', '\_') f from forms)
  select p.* from public.posts p
  where exists (select 1 from words)
    -- every word of the query, in one of its forms
    and not exists (select 1 from words where not exists (select 1 from safe where safe.n = words.n and p.text ilike '%' || safe.f || '%'))
    and not coalesce(p.deleted, false)
    and (before is null or p.created_at < before)
  order by p.created_at desc, p.id desc
  limit least(greatest(coalesce(lim, 50), 1), 200)
$$;
revoke execute on function public.search_posts(text, timestamptz, int) from public, anon;
grant execute on function public.search_posts(text, timestamptz, int) to authenticated;

drop function if exists public.file_snippets(uuid[], text);
drop trigger if exists post_file_texts_tidy on public.posts;
drop function if exists private.post_file_texts_tidy();
drop table if exists public.post_file_texts;

select 'עדכון 195 בוטל' as status;
