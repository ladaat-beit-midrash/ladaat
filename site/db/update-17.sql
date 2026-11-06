-- ============================================================================
-- לדעת · update 17: texts from the Otzaria library (משרד\סיכומים\אוצריא.md), on Moshe's instruction
-- "לבנות את כל החלקים"
--   source_cache: each daf, chapter or book list the server function site/functions/sources cut out of
--   the library, kept so the library is fetched once and never copied whole. Only the server writes it.
-- Undo: update-17-revert.sql
-- ============================================================================
create table if not exists public.source_cache (
  key         text primary key,                   -- '<path in the library>#8a' (daf 8, amud a), '#p3' (chapter 3), or 'list:bavli'
  text        text not null,
  created_at  timestamptz not null default now()
);
alter table public.source_cache enable row level security;
drop policy if exists "members read" on public.source_cache;
create policy "members read" on public.source_cache for select using (public.is_member());
