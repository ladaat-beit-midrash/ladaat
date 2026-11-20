-- undoes update-215: every mark that is not a like is removed, and the table goes back to one like per member and note.
delete from public.margin_note_likes where emoji <> '👍';
alter table public.margin_note_likes drop constraint if exists margin_note_likes_pkey;
alter table public.margin_note_likes add constraint margin_note_likes_pkey primary key (note_id, member_id);
alter table public.margin_note_likes drop constraint if exists margin_note_likes_emoji_known;
alter table public.margin_note_likes drop column if exists emoji;
select 'update 215 reverted' as status;
