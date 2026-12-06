-- update-260 (Moshe 6.12.2026, through the chief manager: "תגדיר שאתה קורא את כל המיילים בחשבון של לדעת ולוקח אותם לתשומת ליבך"):
-- "תיבת הדואר של האתר". Until now the mail bridge (site/functions/mailbridge) took from the site's Gmail only the members' replies to
-- an update (a plus address); every other mail stayed in the box and nobody saw it. From now on the bridge keeps every other incoming
-- mail here, for the management alone:
--   site_inbox: from (address and name), subject, the plain text cleaned and cut at 4000 letters, the date it was sent, and new/seen.
--   No attachments, no HTML, and the text is never handed to the AI. Members and guests do not read it (RLS: is_admin only).
--   The bridge writes with the service key (no policy for insert); the management only marks a mail seen.
-- bridge_in_call now calls the bridge every 3 minutes even when no member is bridged (the box is read either way); never in the quiet
-- time, as before. The bridge itself still posts replies only when someone is bridged.
-- Check (management): select count(*) filter (where status = 'new'), max(sent_at) from public.site_inbox;
-- Undo: update-260-revert.sql

create table if not exists public.site_inbox (
  id         bigint generated always as identity primary key,
  msg        text not null unique check (char_length(msg) between 1 and 200),
  from_addr  text not null default '' check (char_length(from_addr) <= 320),
  from_name  text not null default '' check (char_length(from_name) <= 200),
  subject    text not null default '' check (char_length(subject) <= 300),
  body       text not null default '' check (char_length(body) <= 4100),
  note       text check (note is null or char_length(note) <= 200),
  sent_at    timestamptz,
  got_at     timestamptz not null default now(),
  status     text not null default 'new' check (status in ('new', 'seen')),
  seen_at    timestamptz,
  seen_by    uuid references public.profiles(id) on delete set null
);
create index if not exists site_inbox_new on public.site_inbox (got_at) where status = 'new';
create index if not exists site_inbox_recent on public.site_inbox (sent_at desc);
alter table public.site_inbox enable row level security;
revoke all on public.site_inbox from anon;
revoke all on public.site_inbox from authenticated;
grant select, update on public.site_inbox to authenticated;
drop policy if exists "management reads the site inbox" on public.site_inbox;
create policy "management reads the site inbox" on public.site_inbox for select using (public.is_admin());
drop policy if exists "management marks the site inbox" on public.site_inbox;
create policy "management marks the site inbox" on public.site_inbox for update using (public.is_admin()) with check (public.is_admin());

-- a mark changes only the status (and stamps who and when); what came in stays as it came
create or replace function public.site_inbox_touch() returns trigger language plpgsql set search_path = public as $$
begin
  new.msg := old.msg; new.from_addr := old.from_addr; new.from_name := old.from_name; new.subject := old.subject; new.body := old.body;
  new.note := old.note; new.sent_at := old.sent_at; new.got_at := old.got_at;
  if new.status is distinct from old.status then
    new.seen_at := case when new.status = 'seen' then now() end;
    new.seen_by := case when new.status = 'seen' then (select auth.uid()) end;
  else new.seen_at := old.seen_at; new.seen_by := old.seen_by; end if;
  return new;
end $$;
drop trigger if exists site_inbox_touch on public.site_inbox;
create trigger site_inbox_touch before update on public.site_inbox for each row execute function public.site_inbox_touch();

-- the inbound call: every 3 minutes outside the quiet time, bridged members or not (update-40 called only when someone was bridged)
create or replace function public.bridge_in_call(how text default '') returns void
language plpgsql security definer set search_path = public as $$
begin
  if how = '' and public.is_quiet() then return; end if;
  perform net.http_post(
    url := 'https://jclvtrmxlqnuxopfcwyv.supabase.co/functions/v1/mailbridge',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'apikey', 'sb_publishable_8iCXm5PtCUu-TxK0nATbdQ_zjMdx5Jc'),
    body := jsonb_build_object('key', (select decrypted_secret from vault.decrypted_secrets where name = 'mail_hook_key'),
      'dry', how = 'dry', 'probe', how = 'probe'),
    timeout_milliseconds := 50000);
end $$;
revoke all on function public.bridge_in_call(text) from public, anon, authenticated;

select 'עדכון 260 הותקן' as status;
