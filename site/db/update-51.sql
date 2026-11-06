-- ============================================================================
-- לדעת · update 51: a free-text email from the management (the "notice" mode of the mail function)
--   notice_reserve(): for the mail function only (service role). Checks that the caller is an admin, that it is not Shabbat or a holiday (is_quiet),
--   and that the list fits what is left of today's shared 95 mails (mail_count). All or nothing. It counts the mails and writes who sent what
--   (subject and number, never the text) to admin_log. notice_refund(): gives back the count of mails that were refused.
--   Nobody can call them from the site or the browser.
--   Also: mailbox_call() / mailbox_result(), a read-only look at the site's mailbox (see the comment above them).
-- Undo: update-51-revert.sql
-- ============================================================================
create or replace function public.notice_reserve(who uuid, cnt int, subj text, dry boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare today date := (now() at time zone 'Asia/Jerusalem')::date; used int; room int;
begin
  if not coalesce((select p.is_admin from profiles p where p.id = who), false) then raise exception 'רק מנהל'; end if;
  perform pg_advisory_xact_lock(hashtext('ladaat-mail'));
  used := coalesce((select c.n from mail_count c where c.day = today), 0);
  room := greatest(95 - used, 0);
  if public.is_quiet() then return jsonb_build_object('ok', false, 'why', 'quiet', 'room', room); end if;
  if cnt < 1 or cnt > room then return jsonb_build_object('ok', false, 'why', 'room', 'room', room); end if;
  if not dry then
    insert into mail_count (day, n) values (today, cnt) on conflict (day) do update set n = mail_count.n + excluded.n;
    insert into admin_log (by_member, text) values (who, 'שלח מייל חופשי ״' || left(coalesce(subj, ''), 120) || '״ ל-' || cnt || ' נמענים');
  end if;
  return jsonb_build_object('ok', true, 'room', room - case when dry then 0 else cnt end);
end $$;

create or replace function public.notice_refund(cnt int) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtext('ladaat-mail'));
  update mail_count set n = greatest(n - greatest(cnt, 0), 0) where day = (now() at time zone 'Asia/Jerusalem')::date;
end $$;

revoke all on function public.notice_reserve(uuid, int, text, boolean) from public, anon, authenticated;
revoke all on function public.notice_refund(int) from public, anon, authenticated;
grant execute on function public.notice_reserve(uuid, int, text, boolean) to service_role;
grant execute on function public.notice_refund(int) to service_role;

-- ----------------------------------------------------------------------------
-- Read-only look at the site's mailbox, for the management (by hand from run.ps1; nobody can call these from the site)
--   select public.mailbox_call('{"list": true, "limit": 20}');            -> a request id (the call runs in the background)
--   select public.mailbox_call('{"list": true, "q": "word"}');           headers of the inbox and the sent mail that match
--   select public.mailbox_call('{"read": 1234}');                        the plain text of one message ('{"read": 99, "folder": "sent"}' for the sent mail)
--   select public.mailbox_result(<id>);                                   after a few seconds: the answer, and it is DELETED from net._http_response at once
-- The mail function opens the mailbox read-only and never changes a flag. The key is added here from the vault; nobody types it.
-- ----------------------------------------------------------------------------
create or replace function public.mailbox_call(args jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare rid bigint;
begin
  select net.http_post(
    url := 'https://jclvtrmxlqnuxopfcwyv.supabase.co/functions/v1/mailbridge',
    headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', 'sb_publishable_8iCXm5PtCUu-TxK0nATbdQ_zjMdx5Jc'),
    body := (coalesce(args, '{}'::jsonb) - 'key' - 'dry' - 'probe') || jsonb_build_object('key', (select decrypted_secret from vault.decrypted_secrets where name = 'mail_hook_key')),
    timeout_milliseconds := 50000) into rid;
  return rid;
end $$;

create or replace function public.mailbox_result(rid bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  select status_code, content, error_msg into r from net._http_response where id = rid;
  if not found then return jsonb_build_object('pending', true); end if;
  -- the mail text must not stay in the table: it is removed as soon as it has been read (pg_net also drops old answers after its own ttl, 6 hours by default)
  begin delete from net._http_response where id = rid; exception when others then null; end;
  return jsonb_build_object('status', r.status_code, 'content', r.content, 'error', r.error_msg);
end $$;

revoke all on function public.mailbox_call(jsonb) from public, anon, authenticated;
revoke all on function public.mailbox_result(bigint) from public, anon, authenticated;
select 'update 51 installed' as status;