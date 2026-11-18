-- undoes update-163 (run only after the site went back to the version that listens to the "hide" broadcast: a page that listens to
-- access_changes while the table is out of the publication loses its whole live connection)
alter publication supabase_realtime drop table public.access_changes;
alter table public.margin_notes replica identity full;
alter table public.margin_note_likes replica identity full;
