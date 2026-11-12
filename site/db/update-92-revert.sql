-- לדעת · update 92, revert: back to update-28's 300 characters (a longer simcha already saved is shortened first)
update public.simchas set text = left(text, 300) where char_length(text) > 300;
alter table public.simchas drop constraint if exists simchas_text_check;
alter table public.simchas add constraint simchas_text_check check (char_length(text) <= 300);
