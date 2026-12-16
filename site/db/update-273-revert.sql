-- ביטול update-273: מפסיק את ההערות בערוץ ההתראות. המפתח github_notify_token בכספת לא נמחק.
begin;
drop trigger if exists gh_notify_contact on public.contacts;
drop trigger if exists gh_notify_office_chat on public.office_chat;
drop function if exists public.gh_notify_contact();
drop function if exists public.gh_notify_office_chat();
drop function if exists public.gh_notify(text, text);
drop table if exists public.gh_notified;
commit;
