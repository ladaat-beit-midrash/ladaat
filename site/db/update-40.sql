-- ============================================================================
-- לדעת · update 40: the mail bridge (גשר מייל), for a member who rarely reaches the web
--   • the management switches it on per member (admin_bridge_set); the address is the member's own profile email;
--   • out: new posts in his spaces are emailed in groups (function "mail", mode 'bridge'), Reply-To is a personal
--     plus address carrying a long random token (bridge_tokens), one per space or thread;
--   • in: function "mailbridge" reads the site's Gmail by IMAP and posts through bridge_post() only after the checks;
--   • the daily mail budget (mail_count) is shared; the bridge stops at 80 of the 95 and leaves the rest to the other mail;
--   • nothing goes out or comes in during Shabbat and Yom Tov (is_quiet()); it waits until havdalah.
-- Needs updates 10, 16, 24 and 25. Undo: update-40-revert.sql
-- ============================================================================

create table if not exists public.mail_bridge (
  member_id  uuid primary key references public.profiles(id) on delete cascade,
  enabled    boolean not null default false,
  cursor_at  timestamptz not null default now(),      -- posts up to here were already emailed (or skipped)
  enabled_at timestamptz,
  enabled_by uuid references public.profiles(id) on delete set null
);
create table if not exists public.bridge_tokens (
  token        text primary key,
  member_id    uuid not null references public.profiles(id) on delete cascade,
  space_id     uuid not null references public.spaces(id) on delete cascade,
  thread_id    uuid references public.threads(id) on delete cascade,
  tkey         uuid generated always as (coalesce(thread_id, '00000000-0000-0000-0000-000000000000'::uuid)) stored,
  active       boolean not null default true,
  created_at   timestamptz not null default now(),
  last_used_at timestamptz,
  unique (member_id, space_id, tkey)
);
create table if not exists public.bridge_seen (msg text primary key, at timestamptz not null default now());
create table if not exists public.bridge_events (
  id        bigserial primary key,
  at        timestamptz not null default now(),
  kind      text not null check (kind in ('posted', 'refused')),
  member_id uuid references public.profiles(id) on delete set null,
  space_id  uuid references public.spaces(id) on delete set null,
  reason    text,
  who       text                                      -- the sender address as it arrived (never the content)
);
alter table public.mail_bridge enable row level security;      -- no policies: server functions only
alter table public.bridge_tokens enable row level security;
alter table public.bridge_seen enable row level security;
alter table public.bridge_events enable row level security;
alter table public.posts add column if not exists via_mail boolean not null default false;

-- the same visibility as can_see_space(), for any member m, and never a removed space
create or replace function public.bridge_sees(m uuid, s uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from spaces sp where sp.id = s and sp.deleted_at is null and (
    sp.is_public
    or exists (select 1 from space_members sm where sm.space_id = sp.id and sm.member_id = m)
    or (sp.fixed and exists (select 1 from profiles p where p.id = m and p.is_inner))));
$$;
create or replace function public.bridge_key_ok(key text) returns boolean
language sql stable security definer set search_path = public as $$
  select key is not null and key = (select decrypted_secret from vault.decrypted_secrets where name = 'mail_hook_key');
$$;
revoke all on function public.bridge_sees(uuid, uuid) from public, anon, authenticated;
revoke all on function public.bridge_key_ok(text) from public, anon, authenticated;

-- ---------------------------------------------------------------- the management's side
create or replace function public.admin_bridge_set(member uuid, on_ boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'רק הנהלת בית המדרש'; end if;
  if not exists (select 1 from profiles where id = member) then raise exception 'לא נמצא'; end if;
  insert into mail_bridge (member_id, enabled, cursor_at, enabled_at, enabled_by)
    values (member, on_, now(), case when on_ then now() end, auth.uid())
  on conflict (member_id) do update set enabled = excluded.enabled, enabled_by = excluded.enabled_by,
    cursor_at = case when excluded.enabled and not mail_bridge.enabled then now() else mail_bridge.cursor_at end,   -- no backlog
    enabled_at = case when excluded.enabled and not mail_bridge.enabled then now() else mail_bridge.enabled_at end;
  update bridge_tokens set active = on_ where member_id = member;
end $$;
create or replace function public.admin_bridge_list() returns table (member_id uuid, enabled boolean, enabled_at timestamptz)
language sql stable security definer set search_path = public as $$
  select b.member_id, b.enabled, b.enabled_at from mail_bridge b where public.is_admin();
$$;
create or replace function public.admin_bridge_events() returns table (id bigint, at timestamptz, kind text, member_id uuid, space_name text, reason text, who text)
language sql stable security definer set search_path = public as $$
  select e.id, e.at, e.kind, e.member_id, sp.name, e.reason, e.who
    from bridge_events e left join spaces sp on sp.id = e.space_id where public.is_admin() order by e.id desc limit 60;
$$;
revoke all on function public.admin_bridge_set(uuid, boolean) from public, anon;
revoke all on function public.admin_bridge_list() from public, anon;
revoke all on function public.admin_bridge_events() from public, anon;
grant execute on function public.admin_bridge_set(uuid, boolean) to authenticated;
grant execute on function public.admin_bridge_list() to authenticated;
grant execute on function public.admin_bridge_events() to authenticated;

-- ---------------------------------------------------------------- out: what to email now
-- one row per member and space (or thread), with the new posts in it. Moves each member's cursor.
create or replace function public.bridge_claim(key text)
returns table (member_id uuid, email text, name text, prev timestamptz, space_id uuid, space_name text, space_kind text,
               thread_id uuid, thread_title text, token text, posts jsonb)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare room int; r record; n int; cut timestamptz := now() - interval '90 seconds';   -- messages close together become one email
begin
  if not public.bridge_key_ok(key) then raise exception 'bad key'; end if;
  if public.is_quiet() then return; end if;
  perform pg_advisory_xact_lock(hashtext('ladaat-mail'));
  room := 80 - coalesce((select c.n from mail_count c where c.day = (now() at time zone 'Asia/Jerusalem')::date), 0);
  if room <= 0 then return; end if;
  create temp table if not exists pg_temp.bclaim (member_id uuid, email text, name text, prev timestamptz, space_id uuid,
    space_name text, space_kind text, thread_id uuid, thread_title text, posts jsonb) on commit drop;
  truncate pg_temp.bclaim;

  for r in select b.member_id as mid, p.email as em, p.name as nm, b.cursor_at as cur
             from mail_bridge b join profiles p on p.id = b.member_id
            where b.enabled and p.email not like '%.invalid' and b.cursor_at < cut
              and not exists (select 1 from auth.users u where u.id = p.id and u.banned_until > now())
            order by b.cursor_at loop
    insert into pg_temp.bclaim
    select r.mid, r.em, r.nm, r.cur, po.space_id, max(sp.name), max(sp.kind), po.thread_id, max(t.title),
           jsonb_agg(jsonb_build_object('by', coalesce(a.name, 'נציג בית המדרש'), 'text', left(po.text, 3000), 'at', po.created_at) order by po.created_at)
      from posts po join spaces sp on sp.id = po.space_id
      left join threads t on t.id = po.thread_id left join profiles a on a.id = po.author
     where po.created_at > r.cur and po.created_at <= cut
       and po.author is distinct from r.mid
       and not po.deleted and po.hidden_at is null and btrim(po.text) <> ''
       and sp.deleted_at is null and (t.id is null or t.deleted_at is null)
       and public.bridge_sees(r.mid, po.space_id)
       and (po.thread_id is null or public.thread_open_to(po.thread_id, r.mid))   -- closed tags (update 33)
     group by po.space_id, po.thread_id;
    get diagnostics n = row_count;
    if n > room then delete from pg_temp.bclaim c where c.member_id = r.mid; continue; end if;   -- not today; his cursor stays
    room := room - n;
    update mail_bridge b set cursor_at = cut where b.member_id = r.mid;
  end loop;

  insert into bridge_tokens (token, member_id, space_id, thread_id)
    select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), c.member_id, c.space_id, c.thread_id from pg_temp.bclaim c
  on conflict (member_id, space_id, tkey) do nothing;
  insert into mail_count (day, n) select (now() at time zone 'Asia/Jerusalem')::date, count(*) from pg_temp.bclaim having count(*) > 0
    on conflict (day) do update set n = mail_count.n + excluded.n;

  return query select c.member_id, c.email, c.name, c.prev, c.space_id, c.space_name, c.space_kind, c.thread_id, c.thread_title, t.token, c.posts
    from pg_temp.bclaim c join bridge_tokens t on t.member_id = c.member_id and t.space_id = c.space_id
     and t.tkey = coalesce(c.thread_id, '00000000-0000-0000-0000-000000000000'::uuid);
end $$;

-- an email that was refused goes back: the member's cursor returns and the day's count drops
create or replace function public.bridge_unclaim(key text, member uuid, prev timestamptz, emails int)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.bridge_key_ok(key) then raise exception 'bad key'; end if;
  update mail_bridge set cursor_at = least(cursor_at, prev) where member_id = member;
  update mail_count set n = greatest(n - emails, 0) where day = (now() at time zone 'Asia/Jerusalem')::date;
end $$;

-- ---------------------------------------------------------------- in: posting a reply
create or replace function public.bridge_status(key text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.bridge_key_ok(key) then raise exception 'bad key'; end if;
  return jsonb_build_object('quiet', public.is_quiet(), 'on', (select count(*) from mail_bridge where enabled));
end $$;

-- a refused message, written for the management. Never the content, only who and why
create or replace function public.bridge_log(key text, tok text, msg text, reason text, who text)
returns void language plpgsql security definer set search_path = public as $$
declare tk bridge_tokens;
begin
  if not public.bridge_key_ok(key) then raise exception 'bad key'; end if;
  if msg is not null then
    insert into bridge_seen (msg) values (left(msg, 300)) on conflict do nothing;
    if not found then return; end if;
  end if;
  select * into tk from bridge_tokens where token = tok;
  insert into bridge_events (kind, member_id, space_id, reason, who) values ('refused', tk.member_id, tk.space_id, left(reason, 80), left(who, 120));
  delete from bridge_events where id < (select max(id) - 500 from bridge_events);
end $$;

-- the only way in. Every check is repeated here, so a mistake in the function cannot post what should not be posted.
-- dry = true runs all of them and writes nothing.
create or replace function public.bridge_post(key text, tok text, from_addr text, msg text, body text, dry boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare tk bridge_tokens; pr profiles; txt text := left(btrim(coalesce(body, '')), 4000); why text;
begin
  if not public.bridge_key_ok(key) then raise exception 'bad key'; end if;
  if not dry then
    insert into bridge_seen (msg) values (left(msg, 300)) on conflict do nothing;
    if not found then return jsonb_build_object('ok', false, 'reason', 'dup'); end if;
  elsif exists (select 1 from bridge_seen where bridge_seen.msg = left(bridge_post.msg, 300)) then
    return jsonb_build_object('ok', false, 'reason', 'dup');
  end if;

  select * into tk from bridge_tokens where token = tok;
  if not found then why := 'הכתובת לא מוכרת';
  else
    select * into pr from profiles where id = tk.member_id;
    if not tk.active or not exists (select 1 from mail_bridge b where b.member_id = tk.member_id and b.enabled) then why := 'הגשר כבוי';
    elsif exists (select 1 from auth.users u where u.id = tk.member_id and u.banned_until > now()) then why := 'החבר חסום';
    elsif lower(btrim(from_addr)) is distinct from lower(pr.email) then why := 'השולח אינו כתובת החבר';
    elsif not public.bridge_sees(tk.member_id, tk.space_id) then why := 'החבר כבר לא במרחב';
    elsif tk.thread_id is not null and not exists (select 1 from threads t where t.id = tk.thread_id and t.space_id = tk.space_id and t.deleted_at is null) then why := 'השרשור נמחק';
    elsif tk.thread_id is not null and not public.thread_open_to(tk.thread_id, tk.member_id) then why := 'תגית סגורה';
    elsif txt = '' then why := 'הודעה ריקה';
    elsif (select count(*) from posts where author = tk.member_id and via_mail and created_at > now() - interval '1 hour') >= 10
       or (select count(*) from posts where author = tk.member_id and via_mail and created_at > now() - interval '1 day') >= 40 then why := 'יותר מדי הודעות';
    end if;
  end if;

  if why is not null then
    if not dry then
      insert into bridge_events (kind, member_id, space_id, reason, who) values ('refused', tk.member_id, tk.space_id, why, left(from_addr, 120));
    end if;
    return jsonb_build_object('ok', false, 'reason', why);
  end if;
  if not dry then
    insert into posts (space_id, thread_id, author, text, via_mail) values (tk.space_id, tk.thread_id, tk.member_id, txt, true);
    update bridge_tokens set last_used_at = now() where token = tok;
    insert into bridge_events (kind, member_id, space_id, reason, who) values ('posted', tk.member_id, tk.space_id, null, left(from_addr, 120));
    delete from bridge_events where id < (select max(id) - 500 from bridge_events);
    delete from bridge_seen where at < now() - interval '60 days';
  end if;
  return jsonb_build_object('ok', true, 'member', tk.member_id, 'space', tk.space_id, 'thread', tk.thread_id);
end $$;

revoke all on function public.bridge_claim(text) from public, anon, authenticated;
revoke all on function public.bridge_unclaim(text, uuid, timestamptz, int) from public, anon, authenticated;
revoke all on function public.bridge_status(text) from public, anon, authenticated;
revoke all on function public.bridge_log(text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.bridge_post(text, text, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.bridge_claim(text) to service_role;
grant execute on function public.bridge_unclaim(text, uuid, timestamptz, int) to service_role;
grant execute on function public.bridge_status(text) to service_role;
grant execute on function public.bridge_log(text, text, text, text, text) to service_role;
grant execute on function public.bridge_post(text, text, text, text, text, boolean) to service_role;

-- ---------------------------------------------------------------- the schedules
-- out: every 2 minutes, only when someone is bridged and has something waiting (mail_call itself is silent on Shabbat)
select cron.schedule('ladaat-bridge-out', '*/2 * * * *', $$
  select public.mail_call('bridge') where exists (
    select 1 from public.mail_bridge b where b.enabled and exists (
      select 1 from public.posts po where po.created_at > b.cursor_at and po.created_at <= now() - interval '90 seconds'
        and po.author is distinct from b.member_id))
$$);
-- in: every 3 minutes, only when someone is bridged, and never in the quiet time
-- by hand (the manager): select public.bridge_in_call('probe')  checks the IMAP login only;
--                         select public.bridge_in_call('dry')    reads and judges the waiting mail, posts nothing, marks nothing;
-- the answer: select status_code, content from net._http_response order by id desc limit 1;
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
select cron.schedule('ladaat-bridge-in', '*/3 * * * *', $$select public.bridge_in_call()$$);

select 'עדכון 40 הותקן' as status;
