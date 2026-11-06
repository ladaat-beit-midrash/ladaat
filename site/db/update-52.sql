-- לדעת · update 52: the site's manager can send a free-text mail from the site's address, through the same "notice" mode of the mail function.
--   select public.notice_call('{"subject": "...", "text": "...", "extra": ["a@b.c"], "members": ["<id>"]}');   -> a request id
--   select public.mailbox_result(<id>);   a few seconds later: the answer. Counts in the shared daily 95, refuses on Shabbat and holidays, and is logged in admin_log.
-- Only run.ps1 can call it. Undo: update-52-revert.sql
create or replace function public.notice_call(args jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare rid bigint;
begin
  select net.http_post(
    url := 'https://jclvtrmxlqnuxopfcwyv.supabase.co/functions/v1/mail',
    headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', 'sb_publishable_8iCXm5PtCUu-TxK0nATbdQ_zjMdx5Jc'),
    body := (coalesce(args, '{}'::jsonb) - 'key' - 'mode') || jsonb_build_object('mode', 'notice', 'key', (select decrypted_secret from vault.decrypted_secrets where name = 'mail_hook_key')),
    timeout_milliseconds := 50000) into rid;
  return rid;
end $$;
revoke all on function public.notice_call(jsonb) from public, anon, authenticated;
select 'update 52 installed' as status;
