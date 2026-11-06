-- לדעת · undo update 28: the simchas and wishes are removed, and the two profile columns with them
do $$ begin
  if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'simcha_wishes') then
    alter publication supabase_realtime drop table public.simcha_wishes; end if;
  if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'simchas') then
    alter publication supabase_realtime drop table public.simchas; end if;
end $$;
drop table if exists public.simcha_wishes;
drop table if exists public.simchas;
alter table public.profiles drop constraint if exists profiles_learning_now_short;
alter table public.profiles drop column if exists learning_now, drop column if exists no_rank;
