-- ============================================================================
-- לדעת · undo update 23: invitations are no longer emailed. The two new columns are kept (harmless).
-- ============================================================================

select cron.unschedule('ladaat-mail-invites');
drop trigger if exists mail_on_invite on public.invitations;
drop function if exists public.mail_on_invite();
drop function if exists public.mail_invites(text);
drop function if exists public.mail_uninvite(text, uuid);

select 'עדכון 23 בוטל' as status;
