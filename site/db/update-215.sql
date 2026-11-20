-- update-215 (סימונים על הערה בשוליים, משה 20.11.2026): the chat's marks on a margin note, not only a like.
--   margin_note_likes (update-117) gets a column emoji: the kind of mark, one of the chat's (the same list as reactions_emoji_known,
--   update-53). A row written before this update is a like ('👍', the default). The key becomes (note_id, member_id, emoji), so a member
--   may give a note several kinds, one row each, exactly as on a chat message. The reading and writing rules of update-117 stay as they are.
-- It can be run again safely. Undo: update-215-revert.sql
alter table public.margin_note_likes add column if not exists emoji text not null default '👍';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'margin_note_likes_emoji_known') then
    alter table public.margin_note_likes add constraint margin_note_likes_emoji_known check (emoji in ('👍', '🙏', '💡', '❤️', '😮', '💪', '😊', '😢', '🤝'));
  end if;
  -- the key with the kind of mark (the old key, without it, was the table's primary key)
  if not exists (select 1 from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
                 where c.conrelid = 'public.margin_note_likes'::regclass and c.contype = 'p' and a.attname = 'emoji') then
    alter table public.margin_note_likes drop constraint if exists margin_note_likes_pkey;
    alter table public.margin_note_likes add constraint margin_note_likes_pkey primary key (note_id, member_id, emoji);
  end if;
end $$;
select 'עדכון 215 הותקן' as status;
