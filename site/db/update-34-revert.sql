-- undo update 34: back to the tables that were live before (posts, threads, reactions, polls, notifications, events,
-- answers, space members, spaces, chavruta, simchas and their wishes)
do $$ declare t text; begin
  foreach t in array array['profiles','categories','tag_access','site_texts','settings','credit_balances','applications',
                           'app_recommenders','invitations','contacts','purchases','ai_usage']
  loop
    if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime drop table public.%I', t);
    end if;
  end loop;
end $$;

select 'update 34 reverted' as status;
