-- ============================================================================
-- לדעת · undo update 16: no Shabbat and Yom Tov mode. The mail functions go back to update 10.
-- (kikar.html keeps working: without quiet_status() the AI's automatic tasks simply run as before.)
-- ============================================================================

select cron.unschedule(jobname) from cron.job where jobname in ('ladaat-quiet-fetch', 'ladaat-quiet-parse');

-- mail_call and the sweep as in update 10
create or replace function public.mail_call(mode text, member uuid default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform net.http_post(
    url := 'https://jclvtrmxlqnuxopfcwyv.supabase.co/functions/v1/mail',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'apikey', 'sb_publishable_8iCXm5PtCUu-TxK0nATbdQ_zjMdx5Jc'),
    body := jsonb_build_object('mode', mode, 'member', member,
      'key', (select decrypted_secret from vault.decrypted_secrets where name = 'mail_hook_key')),
    timeout_milliseconds := 10000);
end $$;
select cron.schedule('ladaat-mail-sweep', '*/10 * * * *', $$
  select public.mail_call('now') where exists (
    select 1 from public.notifications n join public.mail_state s on s.member_id = n.to_member
      join public.profiles p on p.id = n.to_member
     where n.created_at > now() - interval '1 day'
       and ((coalesce(p.prefs->>'freq', 'day') = 'now' and n.created_at > s.last_mailed_at)
         or (n.kind = 'tag' and coalesce((p.prefs->>'tagMail')::boolean, true) and coalesce(p.prefs->>'freq', 'day') <> 'now'
             and n.created_at > s.last_tag_at))
       and public.note_visible_to(n.to_member, n.target))
$$);

drop function if exists public.quiet_parse();
drop function if exists public.quiet_fetch_now();
drop function if exists public.quiet_status();
drop function if exists public.is_quiet();
drop table if exists public.quiet_fetch;
drop table if exists public.quiet_windows;

select 'עדכון 11 בוטל' as status;
