-- לדעת · update 109: a recording's text goes with the recording (Moshe, 13.11.2026)
-- The text of a voice message is made once and kept for everyone who may read the message (update-45: voice_transcripts, read by
-- whoever reads the post; the ai function answers from it at no cost). It already went with a message that was removed for good
-- (on delete cascade). Now it also goes when the writer edits the message and the recording is no longer in it, or deletes the
-- message (deleted messages keep their row with no files, update-47): only the texts of files still in the message stay.
-- Safe to run again. Revert: update-109-revert.sql.

create or replace function public.voice_text_follows_file() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.files is not distinct from old.files and new.deleted is not distinct from old.deleted then return new; end if;
  delete from public.voice_transcripts v
   where v.post_id = new.id
     and (coalesce(new.deleted, false)
          or not exists (select 1 from jsonb_array_elements(case when jsonb_typeof(new.files) = 'array' then new.files else '[]'::jsonb end) x
                         where x->>'path' = v.file));
  return new;
end $$;
revoke all on function public.voice_text_follows_file() from public, anon, authenticated;
drop trigger if exists voice_text_follows_file on public.posts;
create trigger voice_text_follows_file after update of files, deleted on public.posts for each row execute function public.voice_text_follows_file();
