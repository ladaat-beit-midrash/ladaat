-- לדעת · update 282: סימונים בגשר המייל, כתגובת אימוג'י אמיתית של Gmail (משה, 19.12.2026: ״בגשר המייל מדווחים גם לייקים?...״)
-- privacy-test: site/functions/mailbridge/test.mjs (הקבוצה ״email reactions״) ו-site/tools/staging/bridge-react-test.js (באתר הניסיון).
-- privacy-review: נסקר בידי המנהל, 19.12.2026: כל הפונקציות security definer עם search_path, רק service_role, בדיקת נראות לפני שליחה וקבלה.
-- married-trace: bridge_mails ו-bridge_react_sent הן טבלאות של השרת בלבד (RLS בלי כללים, אף חבר לא קורא אותן). הן נמחקות עם ההודעה (on delete cascade),
--   ובכל מקרה אין בהן תוכן, רק מזהים. סימון לנשואים בדיעבד לא משאיר בהן עקבה שחבר רואה.
-- 1. bridge_mails: Message-ID של כל מייל שהגשר שלח, ואילו הודעות הוא נשא. בלי זה אי אפשר להגיב על המייל הנכון (In-Reply-To), ואי אפשר
--    לדעת לאיזו הודעה ענה החבר. נשמר 60 יום.
-- 2. bridge_claim: אותה פונקציה של update-75, ובכל הודעה גם ה-id שלה (לצורך bridge_mails).
-- 3. bridge_mail_note: הפונקציה mail רושמת אחרי שליחה מוצלחת את ה-Message-ID והודעות המייל.
-- 4. bridge_react_claim: סימון חדש של חבר על הודעה שחבר אחר קיבל במייל הגשר, והחבר השני עדיין מחובר לגשר, רואה את ההודעה (bridge_sees, member_sees_space,
--    thread_open_to), ולא הוא עשה את הסימון. מחכה 90 שניות (שיספיק לחזור בו), לא בשבת ובחג, בתוך מכסת היום של הגשר (40), עד 20 לריצה, עד 20 לכל מייל
--    (מגבלת Gmail), ופעם אחת לכל סימון ונמען (bridge_react_sent). מחזיר לשרת רק מה שצריך למייל.
-- 5. bridge_react_unclaim: סימון שהמייל שלו לא יצא חוזר לתור ונספר מחדש.
-- 6. bridge_react_in: תגובת אימוג'י שחבר שלח ב-Gmail על מייל גשר. נכנסת רק עם המפתח השמור (שרת), רק מכתובת החבר עצמו, על מייל שהגשר שלח לו
--    (לפי In-Reply-To), רק כשהוא עדיין בגשר ורואה את ההודעה, רק מהסימונים של האתר, בלי סימון כפול, בלי סימון על הודעה של עצמו, ועד 30 בשעה.
--    נכתב בשם החבר כאילו סימן באתר, ולכן ההתראה לכותב ושאר הטריגרים רצים כרגיל. מייל מבוסס כמה הודעות: הסימון על האחרונה בו.
-- 7. cron: ladaat-bridge-react כל 2 דקות, רק כשיש סימון שמחכה. mail_call שותק בשבת ובחג.
-- נשען על update-40, 54, 57, 75, 191 (ועל 275 לצפייה בלבד: אם הוא עוד לא הותקן, הטריגר של שתי הטבלאות מדולג). אפשר להריץ פעמיים. ביטול: update-282-revert.sql

create table if not exists public.bridge_mails (
  msgid     text primary key,
  member_id uuid not null references public.profiles(id) on delete cascade,
  space_id  uuid not null references public.spaces(id) on delete cascade,
  thread_id uuid references public.threads(id) on delete cascade,
  subject   text not null default '',
  post_ids  uuid[] not null default '{}',
  sent_at   timestamptz not null default now()
);
create index if not exists bridge_mails_member on public.bridge_mails (member_id, sent_at desc);
create index if not exists bridge_mails_posts on public.bridge_mails using gin (post_ids);
create table if not exists public.bridge_react_sent (
  post_id   uuid not null references public.posts(id) on delete cascade,
  reactor   uuid not null references public.profiles(id) on delete cascade,
  emoji     text not null,
  recipient uuid not null references public.profiles(id) on delete cascade,
  msgid     text not null,
  sent_at   timestamptz not null default now(),
  primary key (post_id, reactor, emoji, recipient)
);
create index if not exists bridge_react_sent_msg on public.bridge_react_sent (msgid);
alter table public.bridge_mails enable row level security;          -- no policies: server functions only
alter table public.bridge_react_sent enable row level security;
-- a member who is read-only writes nothing (update-275); the two tables are the server's, the trigger keeps the rule whole
do $$ begin
  if to_regprocedure('public.guard_read_only()') is not null then
    drop trigger if exists a_guard_read_only on public.bridge_mails;
    create trigger a_guard_read_only before insert or update or delete on public.bridge_mails for each statement execute function public.guard_read_only();
    drop trigger if exists a_guard_read_only on public.bridge_react_sent;
    create trigger a_guard_read_only before insert or update or delete on public.bridge_react_sent for each statement execute function public.guard_read_only();
  end if;
end $$;

-- ---------------------------------------------------------------- out: the posts of each mail get an id (as update-75, plus 'id')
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
  room := 40 - coalesce((select c.n from mail_count c where c.day = (now() at time zone 'Asia/Jerusalem')::date), 0);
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
           jsonb_agg(jsonb_build_object('id', po.id, 'by', coalesce(a.name, 'עוזר AI'), 'text', po.text, 'at', po.created_at) order by po.created_at)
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

-- ---------------------------------------------------------------- what was sent: rows [{msgid, member, space, thread, subject, posts:[uuid]}]
create or replace function public.bridge_mail_note(key text, rows jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare x jsonb;
begin
  if not public.bridge_key_ok(key) then raise exception 'bad key'; end if;
  if rows is null or jsonb_typeof(rows) <> 'array' or jsonb_array_length(rows) > 200 then return; end if;
  for x in select * from jsonb_array_elements(rows) loop
    begin
      insert into bridge_mails (msgid, member_id, space_id, thread_id, subject, post_ids)
      values (left(x->>'msgid', 300), (x->>'member')::uuid, (x->>'space')::uuid, nullif(x->>'thread', '')::uuid, left(coalesce(x->>'subject', ''), 300),
              coalesce((select array_agg(v::uuid) from jsonb_array_elements_text(x->'posts') v), '{}'))
      on conflict (msgid) do nothing;
    exception when others then null;   -- a row that does not fit (a deleted space, say) is skipped; the mail itself already went out
    end;
  end loop;
  delete from bridge_mails where sent_at < now() - interval '60 days';
  delete from bridge_react_sent where sent_at < now() - interval '60 days';
end $$;

-- ---------------------------------------------------------------- out: a mark on a post that a bridged member got by mail
create or replace function public.bridge_react_claim(key text)
returns table (post_id uuid, reactor uuid, recipient uuid, emoji text, msgid text, subject text, email text, reactor_name text, author_name text, snippet text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare room int; k int := 0; r record; today date := (now() at time zone 'Asia/Jerusalem')::date;
begin
  if not public.bridge_key_ok(key) then raise exception 'bad key'; end if;
  if public.is_quiet() then return; end if;
  perform pg_advisory_xact_lock(hashtext('ladaat-mail'));
  room := least(20, 40 - coalesce((select c.n from mail_count c where c.day = today), 0));
  if room <= 0 then return; end if;
  create temp table if not exists pg_temp.rclaim (post_id uuid, reactor uuid, recipient uuid, emoji text, msgid text, subject text, email text,
    reactor_name text, author_name text, snippet text) on commit drop;
  truncate pg_temp.rclaim;

  for r in
    select re.post_id as pid, re.member_id as who, re.emoji as em, m.member_id as rec, m.msgid as mid, m.subject as subj, pr.email as addr,
           coalesce(rp.name, '') as rname, coalesce(au.name, 'נציג בית המדרש') as aname, po.text as ptext
      from reactions re
      join posts po on po.id = re.post_id
      join profiles rp on rp.id = re.member_id
      left join profiles au on au.id = po.author
      join bridge_mails m on re.post_id = any(m.post_ids) and m.member_id <> re.member_id        -- one row per reader, on the last mail that carried the post
        and not exists (select 1 from bridge_mails m2 where m2.member_id = m.member_id and re.post_id = any(m2.post_ids) and m2.sent_at > m.sent_at)
      join profiles pr on pr.id = m.member_id
      join mail_bridge mb on mb.member_id = m.member_id and mb.enabled
     where re.created_at <= now() - interval '90 seconds' and re.created_at > now() - interval '2 days'
       and re.created_at > m.sent_at - interval '1 minute'
       and re.emoji in ('👍', '🙏', '💡', '❤️', '😮', '💪', '😊', '😢', '🤝')
       and not po.deleted and po.hidden_at is null
       and rp.removed_at is null and coalesce((to_jsonb(rp)->>'hidden')::boolean, false) = false
       and pr.removed_at is null and pr.email is not null and pr.email not like '%.invalid'
       and not exists (select 1 from auth.users u where u.id = pr.id and u.banned_until > now())
       and public.bridge_sees(pr.id, po.space_id) and public.member_sees_space(pr.id, po.space_id)
       and (po.thread_id is null or public.thread_open_to(po.thread_id, pr.id))
       and not exists (select 1 from bridge_react_sent s where s.post_id = re.post_id and s.reactor = re.member_id and s.emoji = re.emoji and s.recipient = m.member_id)
       and (select count(*) from bridge_react_sent s where s.msgid = m.msgid) < 20
     order by re.created_at
     limit room loop
    -- the cap of 20 marks on one mail is kept inside the same run too
    if (select count(*) from bridge_react_sent s where s.msgid = r.mid) + (select count(*) from pg_temp.rclaim c where c.msgid = r.mid) >= 20 then continue; end if;
    insert into bridge_react_sent (post_id, reactor, emoji, recipient, msgid) values (r.pid, r.who, r.em, r.rec, r.mid) on conflict do nothing;
    if not found then continue; end if;
    insert into pg_temp.rclaim values (r.pid, r.who, r.rec, r.em, r.mid, r.subj, r.addr, r.rname, r.aname,
      left(regexp_replace(btrim(r.ptext), '\s+', ' ', 'g'), 120));
    k := k + 1;
  end loop;
  if k > 0 then
    insert into mail_count (day, n) values (today, k) on conflict (day) do update set n = mail_count.n + excluded.n;
  end if;
  return query select c.post_id, c.reactor, c.recipient, c.emoji, c.msgid, c.subject, c.email, c.reactor_name, c.author_name, c.snippet from pg_temp.rclaim c;
end $$;

-- a mark whose mail did not go out goes back to the queue, and the day's count drops. rows: [{post, reactor, emoji, recipient}]
create or replace function public.bridge_react_unclaim(key text, rows jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare x jsonb; total int := 0; c int;
begin
  if not public.bridge_key_ok(key) then raise exception 'bad key'; end if;
  if rows is null or jsonb_typeof(rows) <> 'array' or jsonb_array_length(rows) > 100 then return; end if;
  for x in select * from jsonb_array_elements(rows) loop
    delete from bridge_react_sent s where s.post_id = (x->>'post')::uuid and s.reactor = (x->>'reactor')::uuid and s.emoji = x->>'emoji' and s.recipient = (x->>'recipient')::uuid;
    get diagnostics c = row_count; total := total + c;
  end loop;
  if total > 0 then update mail_count set n = greatest(mail_count.n - total, 0) where day = (now() at time zone 'Asia/Jerusalem')::date; end if;
end $$;

-- ---------------------------------------------------------------- in: an emoji reaction in Gmail on a bridge mail becomes the member's mark on the post
-- dry = true runs every check and writes nothing
create or replace function public.bridge_react_in(key text, msg text, from_addr text, irt text, emoji text, dry boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare bm bridge_mails; pr profiles; po posts; why text; em text := coalesce(emoji, ''); old_claims text; made int;
begin
  if not public.bridge_key_ok(key) then raise exception 'bad key'; end if;
  if not dry then
    insert into bridge_seen (msg) values (left(msg, 300)) on conflict do nothing;
    if not found then return jsonb_build_object('ok', false, 'reason', 'dup'); end if;
  elsif exists (select 1 from bridge_seen where bridge_seen.msg = left(bridge_react_in.msg, 300)) then
    return jsonb_build_object('ok', false, 'reason', 'dup');
  end if;

  select * into bm from bridge_mails where bridge_mails.msgid = left(coalesce(irt, ''), 300);
  if bm.msgid is null then return jsonb_build_object('ok', false, 'reason', 'not a bridge mail'); end if;   -- no log: it may be a reply to any other mail
  select * into pr from profiles where id = bm.member_id;
  -- the last post of that mail that can still be marked
  select p.* into po from posts p where p.id = any(bm.post_ids) and not p.deleted and p.hidden_at is null and p.author is distinct from bm.member_id
   order by p.created_at desc limit 1;

  if pr.id is null or pr.removed_at is not null then why := 'החבר לא נמצא';
  elsif exists (select 1 from auth.users u where u.id = pr.id and u.banned_until > now()) then why := 'החבר חסום';
  elsif lower(btrim(from_addr)) is distinct from lower(btrim(pr.email)) then why := 'השולח אינו כתובת החבר';
  elsif not exists (select 1 from mail_bridge b where b.member_id = pr.id and b.enabled) then why := 'הגשר כבוי';
  elsif po.id is null then why := 'ההודעה כבר לא קיימת';
  elsif not public.bridge_sees(pr.id, po.space_id) or not public.member_sees_space(pr.id, po.space_id) then why := 'החבר כבר לא במרחב';
  elsif po.thread_id is not null and not public.thread_open_to(po.thread_id, pr.id) then why := 'תגית סגורה';
  elsif em not in ('👍', '🙏', '💡', '❤️', '😮', '💪', '😊', '😢', '🤝') then why := 'הסימון לא קיים באתר';
  elsif (select count(*) from bridge_events e where e.member_id = pr.id and e.reason like 'סימון %' and e.at > now() - interval '1 hour') >= 30 then why := 'יותר מדי סימונים';
  elsif exists (select 1 from reactions r where r.post_id = po.id and r.member_id = pr.id and r.emoji = em) then why := 'כבר מסומן';
  end if;

  if why is not null then
    if not dry then
      insert into bridge_events (kind, member_id, space_id, reason, who) values ('refused', pr.id, bm.space_id, left('סימון: ' || why, 80), left(from_addr, 120));
    end if;
    return jsonb_build_object('ok', false, 'reason', why);
  end if;
  if dry then return jsonb_build_object('ok', true, 'dry', true, 'member', pr.id, 'post', po.id); end if;

  -- written as the member, so the site's own triggers run as for a mark made on the site; then the identity goes back
  old_claims := current_setting('request.jwt.claims', true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pr.id, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', pr.id::text, true);
  begin
    insert into reactions (post_id, member_id, emoji) values (po.id, pr.id, em) on conflict do nothing;
    get diagnostics made = row_count;
  exception when others then
    perform set_config('request.jwt.claims', coalesce(old_claims, ''), true);
    perform set_config('request.jwt.claim.sub', '', true);
    insert into bridge_events (kind, member_id, space_id, reason, who) values ('refused', pr.id, bm.space_id, left('סימון לא נכתב: ' || sqlerrm, 80), left(from_addr, 120));
    return jsonb_build_object('ok', false, 'reason', left(sqlerrm, 120));
  end;
  perform set_config('request.jwt.claims', coalesce(old_claims, ''), true);
  perform set_config('request.jwt.claim.sub', '', true);
  if made = 0 then return jsonb_build_object('ok', false, 'reason', 'כבר מסומן'); end if;

  -- the mark came from this member: he is never sent a mail about it (bridge_react_claim skips the reactor's own address), and the others get it as any mark
  insert into bridge_events (kind, member_id, space_id, reason, who) values ('posted', pr.id, bm.space_id, 'סימון ' || em, left(from_addr, 120));
  delete from bridge_events where id < (select max(id) - 500 from bridge_events);
  delete from bridge_seen where at < now() - interval '60 days';
  return jsonb_build_object('ok', true, 'member', pr.id, 'post', po.id, 'emoji', em);
end $$;

revoke all on function public.bridge_claim(text) from public, anon, authenticated;
revoke all on function public.bridge_mail_note(text, jsonb) from public, anon, authenticated;
revoke all on function public.bridge_react_claim(text) from public, anon, authenticated;
revoke all on function public.bridge_react_unclaim(text, jsonb) from public, anon, authenticated;
revoke all on function public.bridge_react_in(text, text, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.bridge_claim(text) to service_role;
grant execute on function public.bridge_mail_note(text, jsonb) to service_role;
grant execute on function public.bridge_react_claim(text) to service_role;
grant execute on function public.bridge_react_unclaim(text, jsonb) to service_role;
grant execute on function public.bridge_react_in(text, text, text, text, text, boolean) to service_role;

-- every 2 minutes, only when a mark is waiting for a mail that went out (mail_call itself is silent on Shabbat and Yom Tov)
select cron.schedule('ladaat-bridge-react', '*/2 * * * *', $$
  select public.mail_call('react') where exists (
    select 1 from public.reactions re where re.created_at <= now() - interval '90 seconds' and re.created_at > now() - interval '2 days'
      and exists (select 1 from public.bridge_mails b where re.post_id = any(b.post_ids) and b.member_id <> re.member_id
                    and not exists (select 1 from public.bridge_react_sent s where s.post_id = re.post_id and s.reactor = re.member_id and s.emoji = re.emoji and s.recipient = b.member_id)))
$$);

select 'עדכון 282 הותקן' as status;
