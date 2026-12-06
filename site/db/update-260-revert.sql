-- undo update-260: the site's inbox table goes (with the mail kept in it), and the inbound call is again only when someone is bridged
drop table if exists public.site_inbox;
drop function if exists public.site_inbox_touch();

create or replace function public.bridge_in_call(how text default '') returns void
language plpgsql security definer set search_path = public as $$
begin
  if how = '' and (public.is_quiet() or not exists (select 1 from mail_bridge where enabled)) then return; end if;
  perform net.http_post(
    url := 'https://jclvtrmxlqnuxopfcwyv.supabase.co/functions/v1/mailbridge',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'apikey', 'sb_publishable_8iCXm5PtCUu-TxK0nATbdQ_zjMdx5Jc'),
    body := jsonb_build_object('key', (select decrypted_secret from vault.decrypted_secrets where name = 'mail_hook_key'),
      'dry', how = 'dry', 'probe', how = 'probe'),
    timeout_milliseconds := 50000);
end $$;
revoke all on function public.bridge_in_call(text) from public, anon, authenticated;

select 'עדכון 260 בוטל' as status;
