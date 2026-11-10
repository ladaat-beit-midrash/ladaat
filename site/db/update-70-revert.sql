-- לדעת · undo update 70 (a wedding announcement no longer marks the status; marks already made stay)
drop trigger if exists simcha_wedding_marks on public.simchas;
drop function if exists public.simcha_wedding_marks();
