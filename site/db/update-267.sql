-- לדעת · update 267: פתיחת דיון חדש במייל (פנייה 9ed612f1 של יוסי כהן; משה אישר לבנות ב-15.12.2026)
-- privacy-review: המנהל הראשי, 15.12.2026 (נסקר לפני ההרצה בחי).
-- חבר שולח מייל לכתובת אישית שלו (<תיבת האתר>+new<64 תווים>@...), ונפתח דיון חדש בפורום הפתוח: נושא המייל הוא הכותרת, והגוף הוא ההודעה הראשונה.
-- 1. topic_tokens: כתובת אישית אחת לכל חבר. החבר מבקש אותה בעצמו מההגדרות (topic_mail_address), ויכול להחליף אותה בחדשה (רענון), והישנה מפסיקה לעבוד.
-- 2. topic_post: הדרך היחידה פנימה, רק עם המפתח השמור (mail_hook_key), רק לשרת. כל בדיקה חוזרת כאן:
--    הכתובת האישית פעילה; החבר לא הוסר ולא חסום; כתובת השולח היא בדיוק כתובת המייל של החבר, והיא מאומתת (email_confirmed_at);
--    החבר רואה את הפורום; כותרת והודעה לא ריקות; לא יותר מ-3 דיונים בשעה ו-8 ביום לחבר, ו-40 ביום לכל האתר; מייל שכבר טופל לא נכנס שוב.
--    (בדיקת DKIM/SPF וכתובת From יחידה נעשית בפונקציה mailbridge לפני הקריאה, כמו בתשובות.)
--    הדיון נכתב בשם החבר כאילו כתב אותו באתר: auth.uid() הוא החבר בזמן ההוספה בלבד, ולכן כל הטריגרים של האתר רצים כרגיל:
--    מגבלת הכתיבה (write_rate), ההתראה ״דיון חדש״ (update-93), התיוגים (notes_on_post) וכו'. אחר כך הזהות חוזרת למה שהייתה.
--    ההודעה מסומנת via_mail, והמשגיח וועדת רוח האתר קוראים אותה כמו כל הודעה בפורום הפתוח (guard_source לא מבדיל).
-- 3. topic_confirm: למייל האישור (הפונקציה mail, מצב 'topic'): כתובת החבר, שמו, הכותרת, ותופס מקום אחד מ-95 המיילים של היום (עד 90, כדי להשאיר מקום).
-- 4. topic_conf: פורום היעד (ברירת מחדל: general) ומתג כיבוי. הכתובת של תיבת האתר נכתבת לכאן על ידי mailbridge בכל ריצה (topic_inbox).
-- 5. topic_events: יומן להנהלה. מי ולמה, בלי תוכן המייל.
-- כיבוי: update public.topic_conf set enabled = false;
-- privacy: topic_confirm ו-topic_post רק לשרת עם המפתח השמור, ומחזירים רק לכותב עצמו את הכותרת של הדיון שלו (בפורום הפתוח, שהוא רואה: bridge_sees,
--   כמו can_see_space). דיון חדש אין לו עוד תגית, ולכן thread_open_to לא חל. מי שתויג במייל נבחר רק אם הוא רואה את הפורום (bridge_sees).
--   topic_mail_address מחזיר לחבר רק את הכתובת שלו ואת שם הפורום. admin_topic_events: להנהלה בלבד (is_admin).
-- privacy-test: site/functions/mailbridge/test.mjs (הקבוצה ״a new discussion by mail״). את topic_post צריך לבדוק באתר הניסיון אחרי ההתקנה, ראו את הדוח.
-- married-trace: topic_events הוא יומן להנהלה בלבד, ואף חבר לא קורא אותו. הדיון עצמו נפתח בפורום הפתוח, כמו דיון שנפתח באתר.
-- נשען על update-40 (bridge_key_ok, bridge_seen, bridge_sees, posts.via_mail), update-93, update-260. אפשר להריץ פעמיים. ביטול: update-267-revert.sql

create table if not exists public.topic_conf (
  id         int primary key default 1 check (id = 1),
  enabled    boolean not null default true,
  space_slug text not null default 'general',
  inbox      text check (inbox is null or inbox ~ '^[a-z0-9._-]+@[a-z0-9.-]+\.[a-z]{2,}$')
);
insert into public.topic_conf (id) values (1) on conflict do nothing;

create table if not exists public.topic_tokens (
  member_id    uuid primary key references public.profiles(id) on delete cascade,
  token        text not null unique check (token ~ '^[0-9a-f]{64}$'),
  created_at   timestamptz not null default now(),
  last_used_at timestamptz
);
create table if not exists public.topic_events (
  id        bigserial primary key,
  at        timestamptz not null default now(),
  ok        boolean not null,
  member_id uuid references public.profiles(id) on delete set null,
  thread_id uuid references public.threads(id) on delete set null,
  reason    text,
  who       text
);
create index if not exists topic_events_member_at on public.topic_events (member_id, at) where ok;
alter table public.topic_conf enable row level security;     -- no policies: server functions only
alter table public.topic_tokens enable row level security;
alter table public.topic_events enable row level security;
revoke all on public.topic_conf, public.topic_tokens, public.topic_events from public, anon, authenticated;

-- ---------------------------------------------------------------- the member's side
-- the member's own address for opening a discussion by mail; renew = true replaces it (the old one stops working at once)
create or replace function public.topic_mail_address(renew boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); cf topic_conf; tk text; local text; dom text;
begin
  if me is null then raise exception 'צריך להתחבר'; end if;
  if exists (select 1 from profiles where id = me and removed_at is not null) then raise exception 'לא נמצא'; end if;
  select * into cf from topic_conf where id = 1;
  if cf.id is null or not cf.enabled then return jsonb_build_object('on', false); end if;
  if cf.inbox is null then return jsonb_build_object('on', false, 'why', 'עוד לא הוגדרה תיבת הדואר של האתר'); end if;
  if renew then delete from topic_tokens where member_id = me; end if;
  select token into tk from topic_tokens where member_id = me;
  if tk is null then
    tk := encode(extensions.gen_random_bytes(32), 'hex');
    insert into topic_tokens (member_id, token) values (me, tk)
      on conflict (member_id) do update set token = excluded.token, created_at = now(), last_used_at = null;
  end if;
  local := split_part(cf.inbox, '@', 1); dom := split_part(cf.inbox, '@', 2);
  return jsonb_build_object('on', true, 'address', local || '+new' || tk || '@' || dom,
    'space', (select name from spaces where slug = cf.space_slug and deleted_at is null limit 1));
end $$;
revoke all on function public.topic_mail_address(boolean) from public, anon;
grant execute on function public.topic_mail_address(boolean) to authenticated;

-- ---------------------------------------------------------------- the server's side
-- mailbridge writes the site mailbox's address here on every run (so no one has to type it)
create or replace function public.topic_inbox(key text, addr text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.bridge_key_ok(key) then raise exception 'bad key'; end if;
  update topic_conf set inbox = lower(btrim(addr)) where id = 1 and inbox is distinct from lower(btrim(addr))
    and lower(btrim(addr)) ~ '^[a-z0-9._-]+@[a-z0-9.-]+\.[a-z]{2,}$';
end $$;

-- a refused message, for the management: who and why, never the content. Each mail once (bridge_seen)
create or replace function public.topic_log(key text, tok text, msg text, reason text, who text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.bridge_key_ok(key) then raise exception 'bad key'; end if;
  if msg is not null then
    insert into bridge_seen (msg) values (left(msg, 300)) on conflict do nothing;
    if not found then return; end if;
  end if;
  insert into topic_events (ok, member_id, reason, who)
    values (false, (select member_id from topic_tokens where token = tok), left(reason, 80), left(who, 120));
  delete from topic_events where id < (select max(id) - 1000 from topic_events);
end $$;

-- the only way in. dry = true runs every check and writes nothing
create or replace function public.topic_post(key text, tok text, from_addr text, msg text, title text, body text, dry boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare cf topic_conf; tt topic_tokens; pr profiles; sp spaces; why text;
  ttl text := left(btrim(regexp_replace(coalesce(title, ''), '\s+', ' ', 'g')), 200);
  txt text := left(btrim(coalesce(body, '')), 4000);
  new_t uuid; new_p uuid; tagged uuid[]; old_claims text; ai_tag boolean;
begin
  if not public.bridge_key_ok(key) then raise exception 'bad key'; end if;
  if not dry then
    insert into bridge_seen (msg) values (left(msg, 300)) on conflict do nothing;
    if not found then return jsonb_build_object('ok', false, 'reason', 'dup'); end if;
  elsif exists (select 1 from bridge_seen where bridge_seen.msg = left(topic_post.msg, 300)) then
    return jsonb_build_object('ok', false, 'reason', 'dup');
  end if;

  select * into cf from topic_conf where id = 1;
  select * into tt from topic_tokens where token = tok;
  if cf.id is null or not cf.enabled then why := 'פתיחת דיון במייל כבויה';
  elsif tt.member_id is null then why := 'הכתובת לא מוכרת';
  else
    select * into pr from profiles where id = tt.member_id;
    select * into sp from spaces where slug = cf.space_slug and deleted_at is null limit 1;
    if pr.id is null or pr.removed_at is not null then why := 'החבר לא נמצא';
    elsif exists (select 1 from auth.users u where u.id = pr.id and u.banned_until > now()) then why := 'החבר חסום';
    elsif pr.email is null or lower(btrim(from_addr)) is distinct from lower(btrim(pr.email)) then why := 'השולח אינו כתובת החבר';
    elsif not exists (select 1 from auth.users u where u.id = pr.id and u.email_confirmed_at is not null and lower(u.email) = lower(btrim(pr.email))) then why := 'כתובת החבר לא מאומתת';
    elsif sp.id is null or sp.kind <> 'forum' then why := 'הפורום לא נמצא';
    elsif not public.bridge_sees(pr.id, sp.id) then why := 'החבר לא רואה את הפורום';
    elsif ttl = '' then why := 'אין נושא למייל';
    elsif txt = '' then why := 'הודעה ריקה';
    elsif (select count(*) from topic_events e where e.ok and e.member_id = pr.id and e.at > now() - interval '1 hour') >= 3
       or (select count(*) from topic_events e where e.ok and e.member_id = pr.id and e.at > now() - interval '1 day') >= 8 then why := 'יותר מדי דיונים מהמייל';
    elsif (select count(*) from topic_events e where e.ok and e.at > now() - interval '1 day') >= 40 then why := 'יותר מדי דיונים מהמייל היום באתר';
    end if;
  end if;

  if why is not null then
    if not dry then
      insert into topic_events (ok, member_id, reason, who) values (false, tt.member_id, why, left(from_addr, 120));
    end if;
    return jsonb_build_object('ok', false, 'reason', why);
  end if;
  if dry then return jsonb_build_object('ok', true, 'dry', true, 'member', pr.id, 'space', sp.id); end if;

  -- the members tagged in the mail ("@שם"), as on the site; only those who see the forum, never the writer
  select coalesce(array_agg(p.id), '{}') into tagged from profiles p
   where p.removed_at is null and p.id <> pr.id and length(btrim(p.name)) >= 2
     and position('@' || btrim(p.name) in txt) > 0 and public.bridge_sees(p.id, sp.id);

  -- written as the member, so the site's own triggers run as for a discussion opened on the site; then the identity goes back
  old_claims := current_setting('request.jwt.claims', true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pr.id, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', pr.id::text, true);
  begin
    insert into threads (space_id, title, author) values (sp.id, ttl, pr.id) returning id into new_t;
    insert into posts (space_id, thread_id, author, text, via_mail, mentions)
      values (sp.id, new_t, pr.id, txt, true, coalesce(tagged, '{}')) returning id into new_p;
    insert into follows (member_id, thread_id, following) values (pr.id, new_t, true) on conflict do nothing;
  exception when others then
    perform set_config('request.jwt.claims', coalesce(old_claims, ''), true);
    perform set_config('request.jwt.claim.sub', '', true);
    insert into topic_events (ok, member_id, reason, who) values (false, pr.id, left('לא נכתב: ' || sqlerrm, 80), left(from_addr, 120));
    return jsonb_build_object('ok', false, 'reason', left(sqlerrm, 120));
  end;
  perform set_config('request.jwt.claims', coalesce(old_claims, ''), true);
  perform set_config('request.jwt.claim.sub', '', true);

  ai_tag := txt ~* '@(נציג|ai)([^A-Za-zא-ת]|$)';
  update topic_tokens set last_used_at = now() where token = tok;
  insert into topic_events (ok, member_id, thread_id, who) values (true, pr.id, new_t, left(from_addr, 120));
  delete from topic_events where id < (select max(id) - 1000 from topic_events);
  delete from bridge_seen where at < now() - interval '60 days';
  return jsonb_build_object('ok', true, 'member', pr.id, 'space', sp.id, 'thread', new_t, 'post', new_p, 'ai', coalesce(ai_tag, false));
end $$;

-- the confirmation mail: who gets it, and one place out of the day's mails (at most 90 of the 95, so the rest of the mail is never starved)
create or replace function public.topic_confirm(key text, thread uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare th threads; pr profiles; today date := (now() at time zone 'Asia/Jerusalem')::date; used int;
begin
  if not public.bridge_key_ok(key) then raise exception 'bad key'; end if;
  select * into th from threads where id = thread and deleted_at is null;
  if th.id is null then return jsonb_build_object('ok', false, 'why', 'no thread'); end if;
  -- only for a discussion that came by mail in the last hour, once
  if not exists (select 1 from topic_events e where e.ok and e.thread_id = th.id and e.at > now() - interval '1 hour' and e.reason is null) then
    return jsonb_build_object('ok', false, 'why', 'not a mail topic');
  end if;
  select * into pr from profiles where id = th.author;
  if pr.email is null then return jsonb_build_object('ok', false, 'why', 'no address'); end if;
  perform pg_advisory_xact_lock(hashtext('ladaat-mail'));
  used := coalesce((select c.n from mail_count c where c.day = today), 0);
  if used >= 90 then return jsonb_build_object('ok', false, 'why', 'room'); end if;
  insert into mail_count (day, n) values (today, 1) on conflict (day) do update set n = mail_count.n + 1;
  update topic_events set reason = 'אושר במייל' where ok and thread_id = th.id and reason is null;
  return jsonb_build_object('ok', true, 'member', pr.id, 'email', pr.email, 'name', pr.name, 'title', th.title, 'thread', th.id);
end $$;

-- the management's look (admin only)
create or replace function public.admin_topic_events() returns table (at timestamptz, ok boolean, member_id uuid, thread_id uuid, reason text, who text)
language sql stable security definer set search_path = public as $$
  select e.at, e.ok, e.member_id, e.thread_id, e.reason, e.who from topic_events e where public.is_admin() order by e.id desc limit 200;
$$;

revoke all on function public.topic_inbox(text, text) from public, anon, authenticated;
revoke all on function public.topic_log(text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.topic_post(text, text, text, text, text, text, boolean) from public, anon, authenticated;
revoke all on function public.topic_confirm(text, uuid) from public, anon, authenticated;
revoke all on function public.admin_topic_events() from public, anon;
grant execute on function public.topic_inbox(text, text) to service_role;
grant execute on function public.topic_log(text, text, text, text, text) to service_role;
grant execute on function public.topic_post(text, text, text, text, text, text, boolean) to service_role;
grant execute on function public.topic_confirm(text, uuid) to service_role;
grant execute on function public.admin_topic_events() to authenticated;

select 'עדכון 267 הותקן' as status;
