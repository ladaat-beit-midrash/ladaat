-- לדעת · update 288: הצעה חד-פעמית של גשר המייל למי שלא נכנס 14 יום (משה, 20.12.2026: ״להציע את גשר המייל לכל חבר שלא נכנס שבועיים״)
-- privacy-review: ממתין לסקירת ״אבטחה ופרטיות״. בדיקה עצמית 20.12.2026: טבלה אחת חדשה (bridge_offers) סגורה לכל חבר (RLS בלי כללים, בלי הרשאות); שלוש פונקציות לשרת בלבד;
--   ההפעלה נרשמת רק מקישור חתום (HMAC, 30 יום) שנושא חבר אחד, ורק אחרי לחיצה אחת בדף (פתיחה בלבד לא כותבת), ורק לחבר שנשלחה לו הצעה. ההצעה לא נושאת תוכן הודעות.
--   החשיפה שההפעלה פותחת היא של הגשר עצמו (update-40: תוכן שיחות פרטיות מגיע לתיבת המייל), ולכן המייל אומר זאת במפורש.
-- privacy-test: site/tools/staging/bridge-offer-test.js (באתר הניסיון, בעסקה שבוטלה: מי מקבל הצעה ומי לא, פעם אחת, 60 יום אחרי דחייה, הפעלה ודחייה, חבר זר, קישור שפג) ו-site/functions/mail/test.mjs (האסימון החתום).
-- married-trace: אין. לא נוגעים בתוכן.
--
-- מה כבר היה (ולכן לא נבנה כאן): גשר המייל עצמו (update-40 ואחריו), שרק ההנהלה מפעילה לכל חבר, ו״מה קרה בזמן שלא היית״ (דף באתר אחרי 14 יום, למי שחוזר), ו״התגעגענו אליך״ (129) אחרי 60 יום.
-- מה שחסר, והעדכון הזה משלים: חבר שלא נכנס 14 יום ולא יחזור לדף בעצמו, מקבל מייל אחד, עם קישור אחד: דף קטן שבו לוחצים ״להפעיל״ או ״לא, תודה״.
--   הדרך שנבחרה: מייל (פונקציית mail, מצב bridgeoffer), ולא הודעה בצ'אט ״עוזר AI״: מי שלא נכנס לאתר לא יראה הודעה בצ'אט.
-- מי מקבל: לא הוסר, לא חסום, לא הנהלה, לא חשבון בדיקה, ללא קריאה בלבד, עם כתובת אמיתית, לא בחר ״לא לשלוח״ במיילים; לא נכנס 14 יום (member_last_seen);
--   הגשר שלו כבוי ולא כובה אף פעם בידי אחר (שורה עם enabled_at = כובה בכוונה, ולא מציעים); ולא הוצעה לו הצעה בהיעדרות הזו.
-- אחרי הצעה, ואחרי דחייה: לא חוזרת 60 יום, וגם לא באותה היעדרות. הצעה נוספת רק אחרי שהחבר חזר (נכנס) ונעדר שוב 14 יום, ורק 60 יום אחרי האחרונה.
-- בשבת ובחג לא נשלח דבר, רק בין 09:00 ל-18:59 שעון ישראל, ולא כשנשארו פחות מ-10 מיילים במכסה של היום.
-- בטוח להריץ שוב. ביטול: update-288-revert.sql

create table if not exists public.bridge_offers (
  member_id     uuid primary key references public.profiles(id) on delete cascade,
  offered_at    timestamptz,                  -- the last offer (null: claimed back after a mail that was refused)
  prev_offered  timestamptz,                  -- what offered_at was before the claim in progress, to go back to when the mail is refused
  seen_at       timestamptz,                  -- the member's last visit at the time of the offer
  declined_at   timestamptz,
  accepted_at   timestamptz,
  n             int not null default 0,       -- offers made, ever
  tries         int not null default 0        -- refused mails of the current offer (three, and it is given up)
);
alter table public.bridge_offers enable row level security;      -- no policy: only the server reads and writes it
revoke all on public.bridge_offers from anon, authenticated;
grant select, insert, update on public.bridge_offers to service_role;
drop trigger if exists a_guard_read_only on public.bridge_offers;
create trigger a_guard_read_only before insert or update or delete on public.bridge_offers for each statement execute function public.guard_read_only();   -- as every table since update-275

-- 1. who gets an offer now, and the claim, by the mail function (key from the vault, like simcha_claim). At most 5 a run.
create or replace function public.bridge_offer_claim(key text, dry boolean default false, anytime boolean default false, p_only uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  today date := (now() at time zone 'Asia/Jerusalem')::date;
  hr int := extract(hour from (now() at time zone 'Asia/Jerusalem'))::int;
  room int; r record; took int := 0; out jsonb := '[]'::jsonb;
begin
  if not public.bridge_key_ok(key) then raise exception 'bad key'; end if;
  if not anytime and (public.is_quiet() or hr < 9 or hr > 18) then return out; end if;
  perform pg_advisory_xact_lock(hashtext('ladaat-mail'));
  room := 95 - coalesce((select c.n from mail_count c where c.day = today), 0);
  for r in
    select p.id, p.name, p.email, public.member_last_seen(p.id) as seen_at
    from profiles p
    left join bridge_offers o on o.member_id = p.id
    where p.removed_at is null and not p.is_admin and not coalesce(p.no_rank, false) and not coalesce(p.read_only, false)
      and p.id <> '50d832e4-4cbe-47dd-9482-544e40d8c7e4'::uuid and p.name is distinct from 'לדעת את השם'
      and p.email ~ '^[^[:space:]@<>]{1,64}@[^[:space:]@<>]{1,190}\.[^[:space:]@<>]{2,24}$' and p.email not like '%.invalid'
      and coalesce(p.prefs->>'freq', 'day') <> 'off'
      and not exists (select 1 from auth.users u where u.id = p.id and u.banned_until > now())
      and public.member_last_seen(p.id) < now() - interval '14 days'
      -- the bridge is off and was never switched off on purpose: a row with enabled_at was on once and somebody turned it off
      -- (enabled_by too: admin_bridge_set writes it on every switch, so a bridge the management switched off before it was ever on has enabled_by and no enabled_at)
      and not exists (select 1 from mail_bridge b where b.member_id = p.id and (b.enabled or b.enabled_at is not null or b.enabled_by is not null))
      -- once per absence, and 60 days after the last offer or refusal
      and (o.member_id is null
           or (o.offered_at is null and o.tries < 3)                -- a first offer whose mail was refused: tried again, three times at most
           or (o.offered_at < public.member_last_seen(p.id) and o.offered_at < now() - interval '60 days'
               and coalesce(o.declined_at, '-infinity') < now() - interval '60 days' and o.accepted_at is null))
      and (p_only is null or p.id = p_only)
    order by public.member_last_seen(p.id) desc          -- those who left most recently first: the likeliest to come back
    limit 5
  loop
    exit when room - took < 10;                         -- the day's mail is nearly spent: tomorrow
    out := out || jsonb_build_array(jsonb_build_object('member_id', r.id, 'name', r.name, 'email', r.email));
    if dry then continue; end if;
    insert into bridge_offers (member_id, offered_at, prev_offered, seen_at, n, tries)
      values (r.id, now(), null, r.seen_at, 1, 0)
      on conflict (member_id) do update set prev_offered = bridge_offers.offered_at, offered_at = now(), seen_at = r.seen_at,
        declined_at = null, n = bridge_offers.n + 1, tries = case when bridge_offers.offered_at is null then bridge_offers.tries else 0 end;
    took := took + 1;
  end loop;
  if took > 0 then
    insert into mail_count (day, n) values (today, took) on conflict (day) do update set n = mail_count.n + took;
  end if;
  return out;
end $$;
revoke all on function public.bridge_offer_claim(text, boolean, boolean, uuid) from public, anon, authenticated;
grant execute on function public.bridge_offer_claim(text, boolean, boolean, uuid) to service_role;

-- a mail that was refused goes back, and its place in the day's count; three refusals and the offer is given up (it counts as made)
create or replace function public.bridge_offer_unclaim(key text, m uuid) returns void
language plpgsql security definer set search_path = public as $$
declare t int;
begin
  if not public.bridge_key_ok(key) then raise exception 'bad key'; end if;
  update bridge_offers set tries = tries + 1,
      offered_at = case when tries + 1 >= 3 then offered_at else prev_offered end,
      n = case when tries + 1 >= 3 then n else greatest(n - 1, 0) end
    where member_id = m and accepted_at is null and offered_at > now() - interval '1 hour' returning tries into t;
  if t is not null then
    update mail_count set n = greatest(n - 1, 0) where day = (now() at time zone 'Asia/Jerusalem')::date;
  end if;
end $$;
revoke all on function public.bridge_offer_unclaim(text, uuid) from public, anon, authenticated;
grant execute on function public.bridge_offer_unclaim(text, uuid) to service_role;

-- 2. the member's answer, from the link in the mail (the mail function checks the signed token first and passes the member it names).
--    'on': the bridge is switched on for him, as the management would (admin_bridge_set), from now, without a backlog. 'off': no offer for 60 days.
--    The offer must have been made in the last 35 days (the token lives 30).
create or replace function public.bridge_offer_answer(m uuid, ans text, dry boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare pr profiles; o bridge_offers; b mail_bridge; why text;
begin
  select * into pr from profiles where id = m;
  select * into o from bridge_offers where member_id = m;
  select * into b from mail_bridge where member_id = m;
  if pr.id is null or o.member_id is null then return jsonb_build_object('ok', false, 'reason', 'unknown'); end if;
  if ans not in ('on', 'off') then return jsonb_build_object('ok', false, 'reason', 'unknown'); end if;
  -- the state at the time of the answer, not of the offer: a member who became management or read-only after the mail was sent does not get a bridge from it
  if pr.removed_at is not null then why := 'החבר לא נמצא';
  elsif pr.is_admin or coalesce(pr.read_only, false) or coalesce(pr.no_rank, false) then why := 'ההצעה כבר לא בתוקף';
  elsif exists (select 1 from auth.users u where u.id = pr.id and u.banned_until > now()) then why := 'החבר חסום';
  elsif o.offered_at is null or o.offered_at < now() - interval '35 days' then why := 'ההצעה כבר לא בתוקף';
  elsif b.member_id is not null and b.enabled then
    if ans = 'on' then return jsonb_build_object('ok', true, 'already', true); end if;
    why := 'הגשר כבר פועל';
  elsif b.member_id is not null and (b.enabled_at is not null or b.enabled_by is not null) then why := 'הגשר כובה בידי ההנהלה';
  end if;
  if why is not null then return jsonb_build_object('ok', false, 'reason', why); end if;
  if dry then return jsonb_build_object('ok', true, 'dry', true); end if;

  if ans = 'off' then
    update bridge_offers set declined_at = now() where member_id = m;
    insert into admin_log (by_member, text) values (null, 'גשר המייל: ' || coalesce(pr.name, 'חבר') || ' דחה את ההצעה (לא תחזור 60 יום)');
    return jsonb_build_object('ok', true, 'answer', 'off');
  end if;
  insert into mail_bridge (member_id, enabled, cursor_at, enabled_at, enabled_by) values (m, true, now(), now(), m)
    on conflict (member_id) do update set enabled = true, cursor_at = now(), enabled_at = now(), enabled_by = m;   -- no backlog, as admin_bridge_set
  update bridge_tokens set active = true where member_id = m;
  update bridge_offers set accepted_at = now(), declined_at = null where member_id = m;
  insert into admin_log (by_member, text) values (null, 'גשר המייל: ' || coalesce(pr.name, 'חבר') || ' הפעיל אותו מההצעה שנשלחה לו במייל');
  return jsonb_build_object('ok', true, 'answer', 'on');
end $$;
revoke all on function public.bridge_offer_answer(uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.bridge_offer_answer(uuid, text, boolean) to service_role;

-- 3. the schedule: the mail function (mode bridgeoffer) once an hour in the day's hours, and only when there is someone to offer to (the claim itself checks the hour and Shabbat)
create or replace function public.bridge_offer_call() returns void
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.bridge_offer_claim((select decrypted_secret from vault.decrypted_secrets where name = 'mail_hook_key'), true)) then
    perform public.mail_call('bridgeoffer');
  end if;
exception when others then
  insert into admin_log (by_member, text) values (null, 'גשר המייל: הצעה אוטומטית נכשלה (' || left(sqlerrm, 120) || ')');
end $$;
revoke all on function public.bridge_offer_call() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'ladaat-bridge-offer';
    perform cron.schedule('ladaat-bridge-offer', '25 6-17 * * *', $c$select public.bridge_offer_call()$c$);
  end if;
end $$;

select 'עדכון 288 הותקן' as status;
