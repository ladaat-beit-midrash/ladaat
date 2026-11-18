-- update-163 (scan-core, the manager 18.11.2026): two low items from the full scan.
-- 1. "hide": the management's silent removal told every open page by a broadcast on the shared channel "ladaat", where any member may send.
--    One member could keep the whole site reading everything again. Every removal already writes a row in access_changes (note_access_change:
--    threads.deleted_at, posts.hidden_at, spaces.deleted_at, and the other changes of who may see what), and no member can write that table.
--    So the live connection now carries those rows, and the page reads everything again on them; the broadcast is no longer sent or heard.
--    A member receives only the rows meant for everyone or for him (the table's own reading rule).
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'access_changes') then
    alter publication supabase_realtime add table public.access_changes;
  end if;
end $$;
-- 2. margin_notes and margin_note_likes: REPLICA IDENTITY FULL is not needed. Under the reading rules a deletion carries only the key anyway,
--    and both tables have a primary key that is exactly the page's key (id; note_id + member_id).
alter table public.margin_notes replica identity default;
alter table public.margin_note_likes replica identity default;
