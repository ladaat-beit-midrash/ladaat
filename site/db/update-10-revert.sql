-- ============================================================================
-- לדעת · undo update 10: stops all emails from the "mail" function.
-- pg_net and pg_cron stay installed (harmless); the Vault key is removed.
-- ============================================================================

select cron.unschedule(jobname) from cron.job where jobname like 'ladaat-mail-%';
drop trigger if exists mail_on_note on public.notifications;
drop function if exists public.mail_on_note();
drop function if exists public.mail_call(text, uuid);
drop function if exists public.mail_claim(text, text, uuid);
drop function if exists public.mail_unclaim(text, uuid, text, timestamptz);
drop function if exists public.note_visible_to(uuid, jsonb);
drop table if exists public.mail_state;
drop table if exists public.mail_count;
delete from vault.secrets where name = 'mail_hook_key';

select 'עדכון 10 בוטל' as status;
