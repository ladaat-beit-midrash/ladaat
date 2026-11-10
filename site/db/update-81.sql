-- update-81: search finds a word also without the Hebrew letters that join its front (ו ה ב כ ל מ ש and their joins: וה, שב, ומה...).
-- "הברירה" now finds "ברירה", "ושבשבת" finds "שבת". A word still matches as written first; the page ranks a message that has the word
-- as written above one found only through a shorter form (SEARCH_RANK.word above SEARCH_RANK.stem in kikar.html).
-- A shorter form is tried only while it keeps at least three letters, so "בת" is never searched for "שבת", nor "בא" for "הבא".
-- Paging is as before: newest first, 50 at a time, after "before". Still with the caller's own rights: nothing a member may not see.
-- Undo with update-81-revert.sql (back to update-78).
create or replace function public.search_posts(q text, before timestamptz default null, lim int default 50) returns setof public.posts
language sql stable security invoker as $$
  with words as (
    select n, w from unnest(regexp_split_to_array(btrim(coalesce(q, '')), '\s+')) with ordinality as x(w, n) where length(w) >= 2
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
