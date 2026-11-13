-- לדעת · update 117: לייק על הערה בשוליים (13.11.2026, בקשה של יוסי לשבוע)
--  margin_note_likes: חבר מסמן "לייק" על הערה בשוליים של חבר אחר, כמו הלייק הקטן בצ'אט.
--  רואים לייקים רק של הערות שהחבר רשאי לראות (הכלל של margin_notes, שבודק את ההודעה ואת המרחב שלה).
--  לייק רק בשם עצמך, לא על הערה שלך, ומוחקים רק את הלייק שלך. ההערה נמחקת, והלייקים שלה איתה.
-- אפשר להריץ פעמיים. ביטול: update-117-revert.sql

create table if not exists public.margin_note_likes (
  note_id     uuid not null references public.margin_notes(id) on delete cascade,
  member_id   uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (note_id, member_id)
);
alter table public.margin_note_likes enable row level security;
revoke all on public.margin_note_likes from anon, public;
grant select, insert, delete on public.margin_note_likes to authenticated;

-- the margin note itself is read through its own rule (who may see its message), so a like on a note one may not see stays hidden
drop policy if exists "margin likes: who sees the note" on public.margin_note_likes;
create policy "margin likes: who sees the note" on public.margin_note_likes for select to authenticated
  using (public.is_member() and exists (select 1 from public.margin_notes n where n.id = note_id));
drop policy if exists "margin likes: mine, on another's note" on public.margin_note_likes;
create policy "margin likes: mine, on another's note" on public.margin_note_likes for insert to authenticated
  with check (member_id = auth.uid() and public.is_member()
              and exists (select 1 from public.margin_notes n where n.id = note_id and n.author <> auth.uid()));
drop policy if exists "margin likes: only my own" on public.margin_note_likes;
create policy "margin likes: only my own" on public.margin_note_likes for delete to authenticated using (member_id = auth.uid());

do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'margin_note_likes') then
    alter publication supabase_realtime add table public.margin_note_likes;
  end if;
end $$;
alter table public.margin_note_likes replica identity full;

select 'עדכון 117 הותקן' as status;
