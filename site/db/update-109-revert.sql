-- לדעת · update 109, revert: a recording's text stays when the recording leaves the message (as update-45 alone)
drop trigger if exists voice_text_follows_file on public.posts;
drop function if exists public.voice_text_follows_file();
