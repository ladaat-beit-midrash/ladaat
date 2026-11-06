-- ============================================================================
-- לדעת · update 16: Shabbat and Yom Tov (Israel). Only two things stop, as Moshe asked:
--   • emails: none from candle-lighting to havdalah (mail_call); what waited goes out afterwards;
--   • the AI's automatic tasks: kikar.html asks quiet_status() and skips them in that time.
-- The times come from hebcal.com for Jerusalem (candle-lighting 40 minutes before sunset, havdalah at
-- nightfall, Israel Yom Tov with no second day), fetched every night for the next 60 days.
-- Undo: update-16-revert.sql
-- ============================================================================

create table if not exists public.quiet_windows (
  starts  timestamptz primary key,
  ends    timestamptz not null,
  kind    text not null default 'shabbat' check (kind in ('shabbat','chag')),
  title   text                                   -- the Yom Tov's Hebrew name, when there is one
);
alter table public.quiet_windows enable row level security;   -- read only through quiet_status()

-- the last request to hebcal, and whether its answer was read
create table if not exists public.quiet_fetch (
  id      int primary key default 1 check (id = 1),
  req     bigint,
  parsed  boolean not null default false,
  at      timestamptz not null default now()
);
alter table public.quiet_fetch enable row level security;

create or replace function public.is_quiet() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from quiet_windows where now() >= starts and now() < ends);
$$;

-- for the site: the current window, if any, and the next one
create or replace function public.quiet_status() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'now', (select to_jsonb(w) from quiet_windows w where now() >= w.starts and now() < w.ends limit 1),
    'next', (select to_jsonb(w) from quiet_windows w where w.starts > now() order by w.starts limit 1));
$$;
revoke all on function public.is_quiet() from public, anon;
revoke all on function public.quiet_status() from public, anon;
grant execute on function public.quiet_status() to authenticated;

-- asks hebcal; the answer arrives in net._http_response
create or replace function public.quiet_fetch_now() returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into quiet_fetch (id, req, parsed, at) values (1, net.http_get(
    'https://www.hebcal.com/hebcal?v=1&cfg=json&maj=on&c=on&M=on&i=on&lg=he&b=40&geo=pos&latitude=31.778&longitude=35.235&tzid=Asia/Jerusalem'
      || '&start=' || to_char(current_date - 1, 'YYYY-MM-DD') || '&end=' || to_char(current_date + 60, 'YYYY-MM-DD'),
    timeout_milliseconds := 15000), false, now())
  on conflict (id) do update set req = excluded.req, parsed = false, at = now();
end $$;

-- reads hebcal's answer: a window opens at the first candle-lighting and closes at the next havdalah,
-- so Yom Tov next to Shabbat becomes one window. A failed fetch keeps the windows already saved.
create or replace function public.quiet_parse() returns int
language plpgsql security definer set search_path = public as $$
declare items jsonb; it jsonb; st timestamptz; k text; t text; n int := 0;
begin
  select (r.content::jsonb)->'items' into items
    from quiet_fetch f join net._http_response r on r.id = f.req
   where f.id = 1 and not f.parsed and r.status_code = 200;
  if items is null then return 0; end if;
  delete from quiet_windows where starts > now();
  for it in select value from jsonb_array_elements(items) order by value->>'date' loop
    if it->>'category' = 'candles' and st is null then
      st := (it->>'date')::timestamptz; k := 'shabbat'; t := null;
    elsif it->>'category' = 'holiday' and coalesce((it->>'yomtov')::boolean, false) and st is not null then
      k := 'chag'; t := coalesce(t, it->>'hebrew');
    elsif it->>'category' = 'havdalah' and st is not null then
      insert into quiet_windows (starts, ends, kind, title) values (st, (it->>'date')::timestamptz, k, t)
      on conflict (starts) do update set ends = excluded.ends, kind = excluded.kind, title = excluded.title;
      st := null; n := n + 1;
    end if;
  end loop;
  update quiet_fetch set parsed = true where id = 1;
  delete from quiet_windows where ends < now() - interval '30 days';
  return n;
end $$;
revoke all on function public.quiet_fetch_now() from public, anon, authenticated;
revoke all on function public.quiet_parse() from public, anon, authenticated;

-- emails: none while quiet. The sweep looks back 4 days, so "now" emails that waited through
-- a three-day Yom Tov and Shabbat go out right after havdalah; digests just wait for their next run.
create or replace function public.mail_call(mode text, member uuid default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.is_quiet() then return; end if;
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
     where n.created_at > now() - interval '4 days'
       and ((coalesce(p.prefs->>'freq', 'day') = 'now' and n.created_at > s.last_mailed_at)
         or (n.kind = 'tag' and coalesce((p.prefs->>'tagMail')::boolean, true) and coalesce(p.prefs->>'freq', 'day') <> 'now'
             and n.created_at > s.last_tag_at))
       and public.note_visible_to(n.to_member, n.target))
$$);

-- the times: fetched every night at 02:00 UTC, read every 10 minutes when a new answer is waiting
select cron.schedule('ladaat-quiet-fetch', '0 2 * * *', $$select public.quiet_fetch_now()$$);
select cron.schedule('ladaat-quiet-parse', '*/10 * * * *', $$select public.quiet_parse() where exists (select 1 from public.quiet_fetch where not parsed)$$);
select public.quiet_fetch_now();

select 'עדכון 11 הותקן' as status;
