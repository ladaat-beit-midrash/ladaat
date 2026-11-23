-- undoes update-231: the replies on margin notes (and their notice) and editing a margin note. The replies are deleted with their table.
do $$ begin
  if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'margin_note_replies') then
    alter publication supabase_realtime drop table public.margin_note_replies;
  end if;
end $$;
drop trigger if exists notes_on_margin_reply on public.margin_note_replies;
drop function if exists public.notes_on_margin_reply();
drop table if exists public.margin_note_replies;
drop function if exists public.margin_replies_guard();
drop trigger if exists margin_notes_edit_guard on public.margin_notes;
drop function if exists public.margin_notes_edit_guard();
drop policy if exists "margin notes: my own words" on public.margin_notes;
revoke update on public.margin_notes from authenticated;
alter table public.margin_notes drop column if exists edited_at;
select 'update 231 reverted' as status;
