-- לדעת · update 107, revert: no notice when a report is handled (notices already sent stay)
drop trigger if exists contact_done_note on public.contacts;
drop function if exists public.contact_done_note();
