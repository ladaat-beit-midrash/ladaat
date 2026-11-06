-- ============================================================================
-- לדעת · update 34: more of the site arrives live, without a refresh
--   Only ten tables were in the live publication (posts, threads, reactions, polls, notifications, events, answers,
--   space members, spaces, chavruta) and later the simchas. A new member, a changed profile or tag, a text or setting
--   changed by the management, a credit balance, an application or an invitation therefore waited for a refresh.
--   Added here: profiles, categories, tag_access, site_texts, settings, credit_balances, applications,
--   app_recommenders, invitations, contacts, purchases, ai_usage. What a member receives is still decided by the
--   same read rules as everything else (a row he may not read is never sent to him).
-- Undo: update-34-revert.sql
-- ============================================================================
do $$ declare t text; begin
  foreach t in array array['profiles','categories','tag_access','site_texts','settings','credit_balances','applications',
                           'app_recommenders','invitations','contacts','purchases','ai_usage','simchas','simcha_wishes','notifications']
  loop
    if to_regclass('public.' || t) is not null and not exists (
      select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

select 'update 34 installed' as status;
