-- update-195 (19.11.2026, Moshe): the search finds words inside the PDF and Word files attached to messages.
-- The text of each file is taken out once, in the browser of the member who attached it (at upload, and a quiet catch-up for older
-- files: site/src/js/38-file-search.js), and kept here next to its message. Nothing reads files on the server.
-- Who may read a file's text: exactly who may read its message. The rule asks the posts table itself, under the reader's own rules
-- (see posts, closed tags, removed threads, married-only), so a file in a place or discussion closed to a member is closed in the same way.
-- Only the message's author writes the text of its files, and only for a file that is in the message.
-- undo: update-195-revert.sql

create table if not exists public.post_file_texts (
  post_id    uuid not null references public.posts(id) on delete cascade,
  path       text not null check (length(path) between 1 and 400),
  name       text not null default '' check (length(name) <= 300),
  body       text not null default '' check (length(body) <= 60000),   -- the site caps it at 40,000 letters; '' = nothing readable (not tried again)
  author     uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, path)
);
create index if not exists post_file_texts_author on public.post_file_texts (author);
alter table public.post_file_texts enable row level security;
revoke all on public.post_file_texts from public, anon;
grant select, insert, update, delete on public.post_file_texts to authenticated;

drop policy if exists "file text: who reads the message" on public.post_file_texts;
-- (and only while the file is still in the message: a message deleted after it was answered keeps its row with no files)
create policy "file text: who reads the message" on public.post_file_texts for select to authenticated
  using (exists (select 1 from public.posts p where p.id = post_file_texts.post_id and not coalesce(p.deleted, false)
    and p.files @> jsonb_build_array(jsonb_build_object('path', post_file_texts.path))));
drop policy if exists "file text: the author, for a file in the message" on public.post_file_texts;
create policy "file text: the author, for a file in the message" on public.post_file_texts for insert to authenticated
  with check (author = auth.uid() and exists (select 1 from public.posts p where p.id = post_file_texts.post_id and p.author = auth.uid()
    and p.files @> jsonb_build_array(jsonb_build_object('path', post_file_texts.path))));
drop policy if exists "file text: the author updates" on public.post_file_texts;
create policy "file text: the author updates" on public.post_file_texts for update to authenticated
  using (author = auth.uid())
  with check (author = auth.uid() and exists (select 1 from public.posts p where p.id = post_file_texts.post_id and p.author = auth.uid()
    and p.files @> jsonb_build_array(jsonb_build_object('path', post_file_texts.path))));
drop policy if exists "file text: the author or the management removes" on public.post_file_texts;
create policy "file text: the author or the management removes" on public.post_file_texts for delete to authenticated
  using (author = auth.uid() or public.is_admin());

-- a file taken out of its message (an edit, or the message deleted: delete_own_post empties files) takes its text with it
create or replace function private.post_file_texts_tidy() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.post_file_texts f where f.post_id = new.id
    and (coalesce(new.deleted, false) or not coalesce(new.files, '[]'::jsonb) @> jsonb_build_array(jsonb_build_object('path', f.path)));
  return null;
end $$;
revoke all on function private.post_file_texts_tidy() from public, anon, authenticated;
drop trigger if exists post_file_texts_tidy on public.posts;
create trigger post_file_texts_tidy after update of files, deleted on public.posts
  for each row when (old.files is distinct from new.files or old.deleted is distinct from new.deleted)
  execute function private.post_file_texts_tidy();

-- the search: every word of the query in the message or in the text of its files (only files that are still in the message)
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
  cross join lateral (
    select coalesce(p.text, '') || case when p.files <> '[]'::jsonb then coalesce((
      select ' ' || string_agg(f.body, ' ') from public.post_file_texts f
      where f.post_id = p.id and p.files @> jsonb_build_array(jsonb_build_object('path', f.path))), '') else '' end as hay
  ) h
  where exists (select 1 from words)
    -- every word of the query, in one of its forms
    and not exists (select 1 from words where not exists (select 1 from safe where safe.n = words.n and h.hay ilike '%' || safe.f || '%'))
    and not coalesce(p.deleted, false)
    and (before is null or p.created_at < before)
  order by p.created_at desc, p.id desc
  limit least(greatest(coalesce(lim, 50), 1), 200)
$$;
revoke execute on function public.search_posts(text, timestamptz, int) from public, anon;
grant execute on function public.search_posts(text, timestamptz, int) to authenticated;

-- for the results found in a file: which file, and a short piece around the first word of the query found there
create or replace function public.file_snippets(ids uuid[], q text) returns table (post_id uuid, name text, snippet text)
language sql stable security invoker as $$
  with words as (
    select w from unnest(regexp_split_to_array(lower(btrim(left(coalesce(q, ''), 200))), '\s+')) x(w) where length(w) >= 2 limit 8
  ),
  hit as (
    select f.post_id, f.name, f.body,
      (select min(nullif(strpos(lower(f.body), w), 0)) from words) at
    from public.post_file_texts f join public.posts p on p.id = f.post_id
    where f.post_id = any (ids[1:100]) and not coalesce(p.deleted, false) and p.files @> jsonb_build_array(jsonb_build_object('path', f.path))
  )
  select distinct on (post_id) post_id, name,
    case when at > 90 then '…' else '' end || substr(body, greatest(1, at - 90), 260) || case when length(body) > at + 170 then '…' else '' end
  from hit where at is not null
  order by post_id, at
$$;
revoke execute on function public.file_snippets(uuid[], text) from public, anon;
grant execute on function public.file_snippets(uuid[], text) to authenticated;

select 'עדכון 195 הותקן' as status;
