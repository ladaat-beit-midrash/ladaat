-- takes back update-301
do $$
begin
  if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'margin_reply_likes') then
    alter publication supabase_realtime drop table public.margin_reply_likes;
  end if;
end $$;
