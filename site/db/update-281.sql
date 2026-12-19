-- privacy: הטבלה login_emails שומרת כתובת מייל של חבר, והיא נעולה לגמרי: RLS דלוק בלי אף כלל, וההרשאות נשללו מ-anon ומ-authenticated. אף חבר לא קורא אותה, ולא את שלו. רק שלוש פונקציות של ההנהלה (is_admin, כל אחת בודקת בעצמה) קוראות וכותבות, ופונקציה אחת לשרת בלבד (service_role). הכתובת לא נכנסת ליומן הפעולות, לא ל-profiles, לא ל-profile_private, ולא לשום פונקציה שחבר מריץ. אין כאן תוכן של דיונים, הודעות או מקומות סגורים, ולכן אין מה לבדוק מול member_sees_space או thread_open_to.
-- privacy-test: site/tools/tests/privacy-leaks.js, loginEmails() (חבר, מבקר מבחוץ וחשבון נשוי לא קוראים את הטבלה ולא מריצים אף פונקציה; הכתובת לא מופיעה בשום תשובה של חבר).
-- privacy-review: נסקר בידי המנהל, 19.12.2026: login_emails סגורה; ניהול רק is_admin; alt_login_take רק service_role; הכתובת לא חוזרת לחבר.
-- update-281 (ניהול ב, 19.12.2026): ״כתובת נוספת לכניסה״ (משה: ״תן לו כניסה גם ממייל זה״).
--   • login_emails: לכל חבר לכל היותר כתובת אחת נוספת. אותו חשבון ואותו פרופיל: אין כאן חשבון שני. הכתובת הנוספת משמשת לכניסה בלבד.
--   • admin_login_emails() (קריאה), admin_login_email_set(חבר, כתובת) ו-admin_login_email_drop(חבר): רק is_admin. הוספה מסרבת לכתובת שכבר
--     שייכת לחבר (profiles.email או חשבון הכניסה), לכתובת נוספת של חבר אחר, לחבר שהוסר, ולחשבון הנהלה (קישור במייל לא פותח חשבון הנהלה, כמו היום).
--   • alt_login_take(כתובת): לפונקציית mail בלבד (service_role). מחזירה את מזהה החבר רק כשהכתובת רשומה, החבר פעיל ולא בהנהלה, אינה שבת או חג,
--     נשאר מקום במכסה היומית של המיילים (95, משותפת), וחלפה דקה מהמכתב הקודם לאותה כתובת (ולא יותר מעשרה ביום). בכל מקרה אחר: null, בלי הבדל
--     שאפשר לראות. מי שמקיש כתובת שאינה רשומה לא גורם לשום דבר: לא שורה, לא מייל, ולא ספירה.
--   • מה לא משתנה: הכניסה בסיסמה, ״שכחתי סיסמה״ והקישור האישי במייל נשארים כמו שהיו.
-- בטוח להריץ שוב. ביטול: update-281-revert.sql.
begin;

create table if not exists public.login_emails (
  member_id uuid primary key references public.profiles(id) on delete cascade,
  email text not null check (email = lower(btrim(email)) and length(email) <= 254),
  added_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  last_sent timestamptz,
  sent_day date,
  sent_n int not null default 0
);
create unique index if not exists login_emails_email_key on public.login_emails (email);
alter table public.login_emails enable row level security;
revoke all on public.login_emails from public, anon, authenticated;
-- no member writes here (no grant), but the rule of update-275 is that every new table has the guard
drop trigger if exists a_guard_read_only on public.login_emails;
create trigger a_guard_read_only before insert or update or delete on public.login_emails for each statement execute function public.guard_read_only();

-- the management's list: who has an extra address, and which one
create or replace function public.admin_login_emails()
returns table (member_id uuid, email text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'רק הנהלת בית המדרש'; end if;
  return query select l.member_id, l.email, l.created_at from public.login_emails l order by l.created_at;
end $$;

-- add or replace the member's extra address
create or replace function public.admin_login_email_set(p_member uuid, p_email text)
returns void language plpgsql security definer set search_path = public as $$
declare e text := lower(btrim(coalesce(p_email, ''))); who text;
begin
  if not public.is_admin() then raise exception 'רק הנהלת בית המדרש'; end if;
  if e !~ '^[^\s@<>"'',;:()\[\]\\]{1,64}@[^\s@<>"'',;:()\[\]\\]{1,190}\.[^\s@<>"'',;:()\[\]\\]{2,24}$' or length(e) > 254 then raise exception 'כתובת המייל לא תקינה'; end if;
  select p.name into who from public.profiles p where p.id = p_member and p.removed_at is null and not coalesce(p.is_admin, false);
  if not found then raise exception 'החבר לא נמצא, הוסר, או שהוא בהנהלה (בהנהלה נכנסים בסיסמה בלבד)'; end if;
  if exists (select 1 from public.profiles p where lower(btrim(p.email)) = e) or exists (select 1 from auth.users u where lower(btrim(u.email)) = e) then
    raise exception 'הכתובת הזו כבר שייכת לחבר';
  end if;
  if exists (select 1 from public.login_emails l where l.email = e and l.member_id <> p_member) then raise exception 'הכתובת הזו כבר נוספה לחבר אחר'; end if;
  insert into public.login_emails (member_id, email, added_by) values (p_member, e, auth.uid())
    on conflict (member_id) do update set email = excluded.email, added_by = excluded.added_by, created_at = now(), last_sent = null, sent_day = null, sent_n = 0;
  insert into public.admin_log (by_member, text) values (auth.uid(), 'הוסיף כתובת נוספת לכניסה ל-' || coalesce(who, 'חבר'));
end $$;

create or replace function public.admin_login_email_drop(p_member uuid)
returns void language plpgsql security definer set search_path = public as $$
declare who text;
begin
  if not public.is_admin() then raise exception 'רק הנהלת בית המדרש'; end if;
  delete from public.login_emails where member_id = p_member;
  if found then
    select p.name into who from public.profiles p where p.id = p_member;
    insert into public.admin_log (by_member, text) values (auth.uid(), 'הסיר כתובת נוספת לכניסה מ-' || coalesce(who, 'חבר'));
  end if;
end $$;

-- the mail function only: the member this address opens, or null. One place out of the day's shared 95 mails is taken here (a failed send gives it back, notice_refund)
create or replace function public.alt_login_take(p_email text)
returns uuid language plpgsql security definer set search_path = public as $$
declare e text := lower(btrim(coalesce(p_email, ''))); l public.login_emails; today date := (now() at time zone 'Asia/Jerusalem')::date; used int;
begin
  if e = '' or length(e) > 254 then return null; end if;
  perform pg_advisory_xact_lock(hashtext('ladaat-mail'));
  select * into l from public.login_emails x where x.email = e;
  if not found then return null; end if;
  -- an address that became a member's own (or a removed or management member) opens nothing
  if exists (select 1 from public.profiles p where lower(btrim(p.email)) = e) or exists (select 1 from auth.users u where lower(btrim(u.email)) = e) then return null; end if;
  if not exists (select 1 from public.profiles p where p.id = l.member_id and p.removed_at is null and not coalesce(p.is_admin, false)) then return null; end if;
  if public.is_quiet() then return null; end if;
  if l.last_sent is not null and l.last_sent > now() - interval '1 minute' then return null; end if;
  if l.sent_day = today and l.sent_n >= 10 then return null; end if;
  used := coalesce((select c.n from public.mail_count c where c.day = today), 0);
  if used >= 95 then return null; end if;
  insert into public.mail_count (day, n) values (today, 1) on conflict (day) do update set n = public.mail_count.n + 1;
  update public.login_emails set last_sent = now(), sent_day = today, sent_n = case when sent_day = today then sent_n + 1 else 1 end where member_id = l.member_id;
  return l.member_id;
end $$;

revoke all on function public.admin_login_emails() from public, anon;
revoke all on function public.admin_login_email_set(uuid, text) from public, anon;
revoke all on function public.admin_login_email_drop(uuid) from public, anon;
revoke all on function public.alt_login_take(text) from public, anon, authenticated;
grant execute on function public.admin_login_emails() to authenticated;
grant execute on function public.admin_login_email_set(uuid, text) to authenticated;
grant execute on function public.admin_login_email_drop(uuid) to authenticated;
grant execute on function public.alt_login_take(text) to service_role;

commit;
select 'עדכון 281 הותקן' as status;
