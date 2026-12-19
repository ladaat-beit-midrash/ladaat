-- (משה 19.12, ״לא נכון״ על ביטול מיילים: מזל טוב נשלח לבעל השמחה גם אם ביטל מיילים בהעדפות. שאר התנאים נשארים.)
-- privacy: הטבלה simcha_mails סגורה לגמרי (RLS בלי כללים, בלי grant לאף תפקיד): רק פונקציות השרת פנימה, עם המפתח השמור (bridge_key_ok). simcha_claim מחזירה לשרת
--   רק את כתובת המייל של בעל השמחה עצמו, את שמו ואת נוסח השמחה (שכל חבר ממילא רואה באתר). אין תוכן פרטי ואין נמען אחר. המייל הולך רק למי שהשמחה שלו, ולא לחבר
--   שהוסר, לחסום או לכתובת לא תקינה. מי שבחר בהעדפות ״לא לשלוח״ כן מקבל. לא נשלח בשבת וחג (is_quiet) ולא מעבר למכסת היום (95, mail_count).
-- privacy-test: site/tools/staging/sql-tests.js 280 (הרשאות: חבר, אורח ומנהל לא קוראים את הטבלה ולא מריצים את הפונקציות; מי שנבחר ומי שנדחה, ושבת)
-- privacy-review: נסקר בידי המנהל, 19.12.2026: הטבלה בלי grant, הפונקציות security definer עם search_path, claim/unclaim רק ל-service_role, הכתובת יוצאת רק לפונקציית mail.
-- revert: update-280-revert.sql (מוריד את הטריגר, הפונקציות, התור ואת משימת ה-cron, ומשאיר את השמחות כמות שהן)
-- update-280 (מיילים ושמחות, 19.12.2026): משה: ״תשלח מהיום הודעות מזל טוב לבעל השמחה גם למייל״.
--   • כל שמחה חדשה ב-simchas (חוץ מ-welcome, ברכת ההצטרפות) מכניסה שורה אחת לתור simcha_mails. המפתח הוא מזהה השמחה, ולכן מייל אחד לכל שמחה, גם אם היא
--     נערכת אחר כך (הטריגר רק על הוספה). שמחה שהוסרה לפני השליחה לוקחת איתה את שורת התור (on delete cascade).
--   • simcha_claim(key): הפונקציה mail, במצב simcha, מושכת מכאן. היא בודקת שבת וחג, ומכסה, בוחרת מי מקבל ומסמנת ״נשלח״ וסופרת במכסת היום. מי שלא מקבל מסומן ״דולג״ עם הסיבה.
--     שמחה שנשארה בתור יותר מ-3 ימים (השירות היה למטה) לא נשלחת, כדי שלא יגיע מזל טוב ישן.
--   • simcha_unclaim(key, id): שליחה שנכשלה חוזרת לתור והמכסה מוחזרת; אחרי 3 ניסיונות היא מדולגת.
--   • הקריאה לפונקציה: מיד אחרי ההוספה (טריגר, בכל כשל הוא שותק) ובנוסף כל 10 דקות (pg_cron ladaat-simcha-mail, רק כשיש מה לשלוח), כך שגם שמחה שהוכרזה בשבת נשלחת במוצ״ש.
-- בטוח להריץ שוב.
begin;

create table if not exists public.simcha_mails (
  simcha_id uuid primary key references public.simchas(id) on delete cascade,
  member_id uuid not null references public.profiles(id) on delete cascade,
  state     text not null default 'pending' check (state in ('pending', 'sent', 'skipped')),
  why       text,
  tries     int not null default 0,
  queued_at timestamptz not null default now(),
  done_at   timestamptz
);
create index if not exists simcha_mails_pending on public.simcha_mails (queued_at) where state = 'pending';
alter table public.simcha_mails enable row level security;   -- no policies: server functions only
revoke all on public.simcha_mails from public, anon, authenticated;
-- צפייה בלבד (update-275): החסימה על כל טבלה חדשה. השרת והטריגר (auth.uid() ריק) לא נחסמים
drop trigger if exists a_guard_read_only on public.simcha_mails;
create trigger a_guard_read_only before insert or update or delete on public.simcha_mails for each statement execute function public.guard_read_only();

-- a new simcha (not the welcome) joins the queue; a failure here never stops the announcement
create or replace function public.simcha_mail_queue() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'welcome' then return new; end if;
  insert into public.simcha_mails (simcha_id, member_id) values (new.id, new.member_id) on conflict do nothing;
  begin
    perform public.mail_call('simcha');
  exception when others then null;   -- the sweep every ten minutes sends it
  end;
  return new;
exception when others then
  return new;
end $$;
revoke all on function public.simcha_mail_queue() from public, anon, authenticated;
drop trigger if exists simcha_mail_queue on public.simchas;
create trigger simcha_mail_queue after insert on public.simchas for each row execute function public.simcha_mail_queue();

-- the server's side: who gets a mail now. Nothing on Shabbat or a holiday, nothing past the day's 95
create or replace function public.simcha_claim(key text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare today date := (now() at time zone 'Asia/Jerusalem')::date; room int; r record; skp text; out jsonb := '[]'::jsonb; took int := 0;
begin
  if not public.bridge_key_ok(key) then raise exception 'bad key'; end if;
  perform pg_advisory_xact_lock(hashtext('ladaat-mail'));
  if public.is_quiet() then return out; end if;
  room := 95 - coalesce((select c.n from mail_count c where c.day = today), 0);
  for r in
    select q.simcha_id, q.queued_at, s.text, p.id as member_id, p.name, p.email, p.removed_at, p.prefs,
      exists (select 1 from auth.users u where u.id = p.id and u.banned_until > now()) as banned
    from simcha_mails q join simchas s on s.id = q.simcha_id join profiles p on p.id = q.member_id
    where q.state = 'pending' order by q.queued_at limit 50 for update of q skip locked
  loop
    skp := case
      when r.queued_at < now() - interval '3 days' then 'stale'
      when r.removed_at is not null then 'removed'
      when r.banned then 'banned'
      when r.email is null or r.email like '%.invalid' or r.email !~ '^[^[:space:]@<>]{1,64}@[^[:space:]@<>]{1,190}\.[^[:space:]@<>]{2,24}$' then 'noaddr'
      else null end;
    if skp is not null then
      update simcha_mails set state = 'skipped', why = skp, done_at = now() where simcha_id = r.simcha_id;
      continue;
    end if;
    if room - took <= 0 then exit; end if;   -- stays in the queue for tomorrow
    update simcha_mails set state = 'sent', done_at = now() where simcha_id = r.simcha_id;
    took := took + 1;
    out := out || jsonb_build_array(jsonb_build_object('simcha_id', r.simcha_id, 'member_id', r.member_id, 'name', r.name, 'email', r.email, 'text', r.text));
  end loop;
  if took > 0 then
    insert into mail_count (day, n) values (today, took) on conflict (day) do update set n = mail_count.n + took;
  end if;
  return out;
end $$;

-- a mail that was refused goes back to the queue (and its place in the day's count), three tries at most
create or replace function public.simcha_unclaim(key text, sid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare t int;
begin
  if not public.bridge_key_ok(key) then raise exception 'bad key'; end if;
  update simcha_mails set tries = tries + 1, state = case when tries + 1 >= 3 then 'skipped' else 'pending' end,
    why = case when tries + 1 >= 3 then 'failed' else why end, done_at = case when tries + 1 >= 3 then now() else null end
    where simcha_id = sid and state = 'sent' returning tries into t;
  if t is not null then
    update mail_count set n = greatest(n - 1, 0) where day = (now() at time zone 'Asia/Jerusalem')::date;
  end if;
end $$;

revoke all on function public.simcha_claim(text) from public, anon, authenticated;
revoke all on function public.simcha_unclaim(text, uuid) from public, anon, authenticated;
grant execute on function public.simcha_claim(text) to service_role;
grant execute on function public.simcha_unclaim(text, uuid) to service_role;

-- the sweep: every ten minutes, only when something waits (a staging project has no pg_cron: then only the trigger's call works)
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'ladaat-simcha-mail';
    perform cron.schedule('ladaat-simcha-mail', '*/10 * * * *',
      'select public.mail_call(''simcha'') where exists (select 1 from public.simcha_mails where state = ''pending'')');
  end if;
end $$;

commit;
select 'עדכון 280 הותקן' as status;
