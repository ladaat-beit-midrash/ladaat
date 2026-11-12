-- לדעת · update 92: a simcha's words may be a full blessing (Moshe, 12.11.2026)
-- "בשורה טובה" now comes with a ready blessing for each kind of simcha, which the member may change and lengthen.
-- update-28 kept the text to 300 characters; it may now be up to 2000. Safe to run again.
alter table public.simchas drop constraint if exists simchas_text_check;
alter table public.simchas add constraint simchas_text_check check (char_length(text) <= 2000);
