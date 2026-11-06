-- ============================================================================
-- לדעת · update 10: real emails (Resend), sent by the server function "mail"
--   • "now" and tag emails: a trigger on new notifications calls the function (pg_net);
--   • daily and weekly digests: pg_cron calls it at 19:00 Israel time (16:00 UTC);
--   • a sweep every 10 minutes catches "now" emails that waited behind the 1-minute pause.
-- Who gets what is decided here, in mail_claim(), which also moves each member's cursor
-- so nothing is sent twice. Content from a space or סיום the member can't see is never included.
-- Undo: update-10-revert.sql
-- ============================================================================

create extension if not exists pg_net;
create extension if not exists pg_cron;

-- per member: up to when updates and tags were already emailed
create table if not exists public.mail_state (
  member_id      uuid primary key references public.profiles(id) on delete cascade,
  last_mailed_at timestamptz not null default now(),   -- the updates email (freq now / day / week)
  last_tag_at    timestamptz not null default now(),   -- the separate tag email (tagMail)
  last_weekly_at timestamptz                           -- the weekly summary
);
alter table public.mail_state enable row level security;   -- no policies: server only

-- emails sent per day, to stay under Resend's free 100/day
create table if not exists public.mail_count (
  day  date primary key,
  n    int not null default 0
);
alter table public.mail_count enable row level security;

-- existing members start from now, so no backlog is emailed
insert into public.mail_state (member_id) select id from public.profiles on conflict do nothing;

-- the key the function checks before it sends anything; kept only in the Vault
do $$ begin
  if not exists (select 1 from vault.secrets where name = 'mail_hook_key') then
    perform vault.create_secret(encode(gen_random_bytes(24), 'hex'), 'mail_hook_key', 'לדעת: the mail function key');
  end if;
end $$;

-- the same rule as noteVisible() in kikar.html, for any member m
create or replace function public.note_visible_to(m uuid, target jsonb) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when coalesce(target->>'ev', '') ~ '^[0-9a-f-]{36}$' then exists (
      select 1 from events ev where ev.id = (target->>'ev')::uuid
        and (ev.invited is null or ev.created_by = m or m = any(ev.invited)))
    when coalesce(target->>'s', '') ~ '^[0-9a-f-]{36}$' then exists (
      select 1 from spaces sp where sp.id = (target->>'s')::uuid and (
        sp.is_public
        or exists (select 1 from space_members sm where sm.space_id = sp.id and sm.member_id = m)
        or (sp.fixed and exists (select 1 from profiles p where p.id = m and p.is_inner))))
    else false end;
$$;

-- picks who gets an email now, with what, and moves their cursors.
-- mode: 'now' (one member, from the trigger, or all "now" members from the sweep), 'day', 'week', 'test'
create or replace function public.mail_claim(key text, mode text, member uuid default null)
returns table (member_id uuid, email text, name text, title text, kind text, prev timestamptz, notes jsonb, hot jsonb)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  room int;
begin
  if key is null or key <> (select decrypted_secret from vault.decrypted_secrets where name = 'mail_hook_key') then
    raise exception 'bad key';
  end if;
  insert into mail_state (member_id, last_mailed_at, last_tag_at)
    select p.id, p.joined_at, p.joined_at from profiles p on conflict do nothing;
  room := 95 - coalesce((select n from mail_count where day = (now() at time zone 'Asia/Jerusalem')::date), 0);
  if room <= 0 then return; end if;

  create temp table if not exists pg_temp.claim (
    member_id uuid, email text, name text, title text, kind text, prev timestamptz, notes jsonb, hot jsonb) on commit drop;
  truncate pg_temp.claim;

  with pr as (
    select p.id, p.email, p.name, p.title, ms.last_mailed_at, ms.last_tag_at, ms.last_weekly_at,
      coalesce(p.prefs->>'freq', 'day') as freq,
      coalesce((p.prefs->>'tagMail')::boolean, true) as tag_mail,
      coalesce((p.prefs->>'weekly')::boolean, true) as weekly
    from profiles p join mail_state ms on ms.member_id = p.id
    where p.email not like '%.invalid'
      and (member is null or p.id = member)
      and not exists (select 1 from auth.users u where u.id = p.id and u.banned_until > now())
  ),
  -- the updates email: everything since the last one, except tags already sent on their own
  upd as (
    select pr.id, 'updates'::text as kind, pr.last_mailed_at as prev,
      (select jsonb_agg(jsonb_build_object('id', n.id, 'text', n.text, 'kind', n.kind, 'ts', n.created_at) order by n.created_at desc)
         from notifications n
        where n.to_member = pr.id and n.created_at > pr.last_mailed_at and n.created_at <= now()
          and not (n.kind = 'tag' and pr.tag_mail and pr.freq <> 'now')
          and note_visible_to(pr.id, n.target)) as notes
    from pr
    where (mode = 'now' and pr.freq = 'now' and pr.last_mailed_at < now() - interval '1 minute')
       or (mode = 'day' and pr.freq = 'day')
       or (mode = 'week' and pr.freq = 'week')
       or (mode = 'test')
  ),
  -- a tag on its own, for members who want tags at once but the rest later
  tg as (
    select pr.id, 'tag'::text as kind, pr.last_tag_at as prev,
      (select jsonb_agg(jsonb_build_object('id', n.id, 'text', n.text, 'kind', n.kind, 'ts', n.created_at) order by n.created_at desc)
         from notifications n
        where n.to_member = pr.id and n.kind = 'tag' and n.created_at > pr.last_tag_at and n.created_at <= now()
          and note_visible_to(pr.id, n.target)) as notes
    from pr
    where mode = 'now' and pr.tag_mail and pr.freq <> 'now' and pr.last_tag_at < now() - interval '1 minute'
  ),
  -- the weekly summary: the busiest threads of the week in spaces the member can see
  wk as (
    select pr.id, 'weekly'::text as kind, pr.last_weekly_at as prev,
      (select jsonb_agg(h order by (h->>'n')::int desc) from (
         select jsonb_build_object('t', t.id, 'title', t.title, 'n', count(*)) as h
           from posts po join threads t on t.id = po.thread_id
          where po.created_at > now() - interval '7 days' and not po.deleted
            and note_visible_to(pr.id, jsonb_build_object('s', t.space_id))
          group by t.id, t.title order by count(*) desc limit 3) x) as hot
    from pr
    where mode = 'week' and pr.weekly and (pr.last_weekly_at is null or pr.last_weekly_at < now() - interval '6 days')
  )
  insert into pg_temp.claim
  select pr.id, pr.email, pr.name, pr.title, x.kind, x.prev, x.notes, x.hot
  from (
    select id, kind, prev, notes, null::jsonb as hot from upd where notes is not null or mode = 'test'
    union all select id, kind, prev, notes, null from tg where notes is not null
    union all select id, kind, prev, null, hot from wk where hot is not null
  ) x join pr on pr.id = x.id
  limit room;

  -- move the cursors only for what is about to be sent
  update mail_state s set last_mailed_at = now() from pg_temp.claim c where c.member_id = s.member_id and c.kind = 'updates' and mode <> 'test';
  update mail_state s set last_tag_at = now() from pg_temp.claim c where c.member_id = s.member_id and c.kind = 'tag';
  update mail_state s set last_weekly_at = now() from pg_temp.claim c where c.member_id = s.member_id and c.kind = 'weekly';
  insert into mail_count (day, n) select (now() at time zone 'Asia/Jerusalem')::date, count(*) from pg_temp.claim having count(*) > 0
    on conflict (day) do update set n = mail_count.n + excluded.n;

  return query select * from pg_temp.claim;
end $$;

-- if Resend refused an email, its cursor goes back so the next run tries again
create or replace function public.mail_unclaim(key text, member uuid, kind text, prev timestamptz)
returns void language plpgsql security definer set search_path = public as $$
begin
  if key is null or key <> (select decrypted_secret from vault.decrypted_secrets where name = 'mail_hook_key') then
    raise exception 'bad key';
  end if;
  if kind = 'updates' then update mail_state set last_mailed_at = prev where member_id = member;
  elsif kind = 'tag' then update mail_state set last_tag_at = prev where member_id = member;
  elsif kind = 'weekly' then update mail_state set last_weekly_at = prev where member_id = member;
  end if;
  update mail_count set n = greatest(n - 1, 0) where day = (now() at time zone 'Asia/Jerusalem')::date;
end $$;

revoke all on function public.note_visible_to(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.mail_claim(text, text, uuid) from public, anon, authenticated;
revoke all on function public.mail_unclaim(text, uuid, text, timestamptz) from public, anon, authenticated;
grant execute on function public.mail_claim(text, text, uuid) to service_role;
grant execute on function public.mail_unclaim(text, uuid, text, timestamptz) to service_role;

-- calls the function; used by the trigger and the cron jobs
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
revoke all on function public.mail_call(text, uuid) from public, anon, authenticated;

-- a new notification: call at once only if this member wants it at once
create or replace function public.mail_on_note() returns trigger
language plpgsql security definer set search_path = public as $$
declare pr jsonb;
begin
  select prefs into pr from profiles where id = new.to_member;
  if coalesce(pr->>'freq', 'day') = 'now' or (new.kind = 'tag' and coalesce((pr->>'tagMail')::boolean, true)) then
    perform mail_call('now', new.to_member);
  end if;
  return new;
end $$;
drop trigger if exists mail_on_note on public.notifications;
create trigger mail_on_note after insert on public.notifications for each row execute function public.mail_on_note();

-- the schedules, in UTC (Israel is UTC+2/+3). Nothing goes out on Shabbat:
-- the daily digest is at 18:00/19:00 Sun–Thu, Friday morning at 10:00/11:00, and Motzei Shabbat at 21:00/22:00.
-- The weekly summary goes out on Thursday evening. The sweep runs only SQL unless something is waiting.
select cron.schedule('ladaat-mail-day', '0 16 * * 0-4', $$select public.mail_call('day')$$);
select cron.schedule('ladaat-mail-day-fri', '0 8 * * 5', $$select public.mail_call('day')$$);
select cron.schedule('ladaat-mail-day-sat', '0 19 * * 6', $$select public.mail_call('day')$$);
select cron.schedule('ladaat-mail-week', '30 16 * * 4', $$select public.mail_call('week')$$);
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

select 'עדכון 10 הותקן' as status;
