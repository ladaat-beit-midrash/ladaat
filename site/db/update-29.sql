-- ============================================================================
-- לדעת · update 29: every email exactly once; likes and tags only in the daily digest
--   • found (28.10.2026): the invite screen saved 3 addresses twice in one send, and each copy was emailed.
--     Now an address gets one invitation email per day at most, whatever the table holds;
--   • mail_claim and mail_invites take one lock, so two calls at the same moment (the trigger and the
--     10-minute sweep, or two notifications together) can never pick the same rows;
--   • likes and tags no longer send an email at once. They wait for the evening digest:
--     members on "day"/"week" get them in their digest as before; members on "now" get them in a
--     separate evening email; members on "off" with tagMail on get only their tags in the evening.
-- Undo: update-29-revert.sql
-- ============================================================================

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
  -- one claim at a time: a second call waits here, then sees the cursors the first one moved
  perform pg_advisory_xact_lock(hashtext('ladaat-mail'));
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
  -- the updates email. "now" members: everything except likes and tags; "day"/"week": everything
  upd as (
    select pr.id, 'updates'::text as kind, pr.last_mailed_at as prev,
      (select jsonb_agg(jsonb_build_object('id', n.id, 'text', n.text, 'kind', n.kind, 'ts', n.created_at, 'p', n.target->>'p') order by n.created_at desc)
         from notifications n
        where n.to_member = pr.id and n.created_at > pr.last_mailed_at and n.created_at <= now()
          and not (pr.freq = 'now' and n.kind in ('like', 'tag'))
          and note_visible_to(pr.id, n.target)) as notes
    from pr
    where (mode = 'now' and pr.freq = 'now' and pr.last_mailed_at < now() - interval '1 minute')
       or (mode = 'day' and pr.freq = 'day')
       or (mode = 'week' and pr.freq = 'week')
       or (mode = 'test')
  ),
  -- the evening email of likes and tags, for members whose other updates don't wait for a digest
  tg as (
    select pr.id, 'tag'::text as kind, pr.last_tag_at as prev,
      (select jsonb_agg(jsonb_build_object('id', n.id, 'text', n.text, 'kind', n.kind, 'ts', n.created_at, 'p', n.target->>'p') order by n.created_at desc)
         from notifications n
        -- at most two days back: a member who just changed setting doesn't get old likes again
        where n.to_member = pr.id and n.created_at > greatest(pr.last_tag_at, now() - interval '2 days') and n.created_at <= now()
          and (n.kind = 'tag' or (n.kind = 'like' and pr.freq = 'now'))
          and note_visible_to(pr.id, n.target)) as notes
    from pr
    where mode = 'day' and (pr.freq = 'now' or (pr.freq = 'off' and pr.tag_mail))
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
    select upd.id, upd.kind, upd.prev, upd.notes, null::jsonb as hot from upd where upd.notes is not null or mode = 'test'
    union all select tg.id, tg.kind, tg.prev, tg.notes, null from tg where tg.notes is not null
    union all select wk.id, wk.kind, wk.prev, null, wk.hot from wk where wk.hot is not null
  ) x join pr on pr.id = x.id
  limit room;

  update mail_state s set last_mailed_at = now() from pg_temp.claim c where c.member_id = s.member_id and c.kind = 'updates' and mode <> 'test';
  update mail_state s set last_tag_at = now() from pg_temp.claim c where c.member_id = s.member_id and c.kind = 'tag';
  update mail_state s set last_weekly_at = now() from pg_temp.claim c where c.member_id = s.member_id and c.kind = 'weekly';
  insert into mail_count (day, n) select (now() at time zone 'Asia/Jerusalem')::date, count(*) from pg_temp.claim having count(*) > 0
    on conflict (day) do update set n = mail_count.n + excluded.n;

  return query select * from pg_temp.claim;
end $$;

-- invitations: one lock with mail_claim, and one email per address per day. A second invitation row
-- for the same address is marked as mailed without sending it again.
create or replace function public.mail_invites(key text)
returns table (id uuid, email text, subject text, note text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare room int;
begin
  if key is null or key <> (select decrypted_secret from vault.decrypted_secrets where name = 'mail_hook_key') then
    raise exception 'bad key';
  end if;
  perform pg_advisory_xact_lock(hashtext('ladaat-mail'));
  -- copies: same address, already mailed in the last day, or a twin waiting beside an older one
  update invitations i set mailed_at = now()
   where i.status = 'sent' and i.mailed_at is null and (
     exists (select 1 from invitations o where lower(o.email) = lower(i.email) and o.id <> i.id
               and o.mailed_at > now() - interval '1 day')
     or exists (select 1 from invitations o where lower(o.email) = lower(i.email) and o.mailed_at is null and o.status = 'sent'
               and (o.created_at, o.id) < (i.created_at, i.id)));
  room := 95 - coalesce((select n from mail_count where day = (now() at time zone 'Asia/Jerusalem')::date), 0);
  if room <= 0 then return; end if;
  return query
  with picked as (
    select i.id from invitations i
     where i.status = 'sent' and i.mailed_at is null and i.created_at > now() - interval '14 days'
     order by i.created_at limit room for update skip locked),
  done as (
    update invitations i set mailed_at = now() from picked where i.id = picked.id
    returning i.id, i.email, i.subject, i.note)
  select * from done;
  get diagnostics room = row_count;
  if room > 0 then
    insert into mail_count (day, n) values ((now() at time zone 'Asia/Jerusalem')::date, room)
    on conflict (day) do update set n = mail_count.n + excluded.n;
  end if;
end $$;

-- a new notification calls the function at once only for a "now" member, and never for a like or a tag
create or replace function public.mail_on_note() returns trigger
language plpgsql security definer set search_path = public as $$
declare pr jsonb;
begin
  if new.kind in ('like', 'tag') then return new; end if;
  select prefs into pr from profiles where id = new.to_member;
  if coalesce(pr->>'freq', 'day') = 'now' then perform mail_call('now', new.to_member); end if;
  return new;
end $$;

-- the sweep: only "now" members with something other than likes and tags waiting
select cron.schedule('ladaat-mail-sweep', '*/10 * * * *', $$
  select public.mail_call('now') where exists (
    select 1 from public.notifications n join public.mail_state s on s.member_id = n.to_member
      join public.profiles p on p.id = n.to_member
     where n.created_at > now() - interval '4 days'
       and coalesce(p.prefs->>'freq', 'day') = 'now' and n.kind not in ('like', 'tag')
       and n.created_at > s.last_mailed_at
       and public.note_visible_to(n.to_member, n.target))
$$);

select 'עדכון 29 הותקן' as status;
