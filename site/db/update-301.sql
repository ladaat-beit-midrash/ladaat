-- update-301 (29.12.2026, flag from Yossi: side notes): margin_reply_likes (update-261) was never added to the live publication, and the site
-- listens to it (site/db.js, live: true). Realtime then refuses the whole list of tables ("Unable to subscribe to changes ... table:
-- margin_reply_likes"), so a margin note or a reply written by another member does not arrive until the page is read again. Safe to run twice.
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'margin_reply_likes') then
    alter publication supabase_realtime add table public.margin_reply_likes;
  end if;
end $$;
