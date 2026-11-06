-- ============================================================================
-- לדעת · update 28: "לומד כעת", leaving the rankings, and simchas with wishes
-- Moshe: "מאושר. קדימה." (the design head's plan: בית המדרש במבט, לומד כעת, השבוע בבית המדרש, שמחות)
--   profiles.learning_now  a short personal status, up to 60 letters; the member writes and clears it
--   profiles.no_rank       true: the member is left out of every ranking and of the network map
--   simchas                a birth, wedding, bar mitzva, siyum or other, announced by the member or the management
--   simcha_wishes          one "מזל טוב" per member per simcha
-- Who saw a simcha's window is kept in the member's own prefs (prefs.ui.simchasSeen), like the other seen marks.
-- Members only: a visitor, or anyone without a profile, reads nothing here.
-- Undo: update-28-revert.sql
-- ============================================================================

alter table public.profiles add column if not exists learning_now text not null default '',
  add column if not exists no_rank boolean not null default false;
alter table public.profiles drop constraint if exists profiles_learning_now_short;
alter table public.profiles add constraint profiles_learning_now_short check (char_length(learning_now) <= 60);

create table if not exists public.simchas (
  id          uuid primary key default gen_random_uuid(),
  member_id   uuid not null references public.profiles(id) on delete cascade,
  kind        text not null check (kind in ('birth', 'wedding', 'barmitzva', 'siyum', 'other')),
  text        text not null default '' check (char_length(text) <= 300),
  created_by  uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now()
);
create index if not exists simchas_time on public.simchas (created_at desc);

create table if not exists public.simcha_wishes (
  simcha_id   uuid not null references public.simchas(id) on delete cascade,
  member_id   uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (simcha_id, member_id)
);

alter table public.simchas enable row level security;
alter table public.simcha_wishes enable row level security;
revoke all on public.simchas, public.simcha_wishes from anon;
grant select, insert, delete on public.simchas, public.simcha_wishes to authenticated;

-- simchas: every member reads; a member announces about himself, the management about anyone; the announcer or the management removes
drop policy if exists "members read simchas" on public.simchas;
create policy "members read simchas" on public.simchas for select using (public.is_member());
drop policy if exists "announce a simcha" on public.simchas;
create policy "announce a simcha" on public.simchas for insert
  with check (public.is_member() and created_by = auth.uid() and (member_id = auth.uid() or public.is_admin()));
drop policy if exists "remove a simcha" on public.simchas;
create policy "remove a simcha" on public.simchas for delete using (created_by = auth.uid() or public.is_admin());

-- wishes: every member reads; each member writes only his own wish, once (the primary key), and may take it back
drop policy if exists "members read wishes" on public.simcha_wishes;
create policy "members read wishes" on public.simcha_wishes for select using (public.is_member());
drop policy if exists "wish mazal tov" on public.simcha_wishes;
create policy "wish mazal tov" on public.simcha_wishes for insert with check (public.is_member() and member_id = auth.uid());
drop policy if exists "take back own wish" on public.simcha_wishes;
create policy "take back own wish" on public.simcha_wishes for delete using (member_id = auth.uid());

-- live updates for the new tables
do $$ declare t text; begin
  foreach t in array array['simchas', 'simcha_wishes']
  loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
