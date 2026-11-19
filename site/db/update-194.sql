-- update-194: חבר שהתרחק, התראה שקטה למשה (משה, 19.11)
-- כל יום ב-10:00 שעון ישראל, א׳ עד ה׳: חבר שלא נכנס 21 יום ויותר. ״נכנס״ נקבע לפי המאוחר מבין דופק הנוכחות האחרון
-- (presence_beats), הקריאה האחרונה (reads) וההודעה האחרונה. מכתב אחד מחשבון האתר למנהלים, דרך notice_call:
-- ״פלוני לא נכנס X ימים, אולי כדאי לפנות אליו אישית״. זה בא לפני ״מתגעגעים״ האוטומטי (inactive_check: 30 ו-60 יום).
-- לחבר עצמו לא נשלח כלום. המנהלים, חשבון הבדיקה וחבר שהוסר לא נבדקים.
-- כל חבר פעם אחת לכל התרחקות (drift_notes). כשהוא חוזר ומתרחק שוב, מקבלים התראה חדשה. לא בשבת ובחג: מה שחיכה יוצא אחריהם.
-- בהתקנה: מי שכבר רחוק יותר מ-60 יום נרשם בלי מכתב, כי ״מתגעגעים״ כבר טיפל בו. מי שבין 21 ל-60 יום יופיע במכתב הראשון.
-- לביטול: update-194-revert.sql.

create table if not exists public.drift_notes (
  member_id uuid not null references public.profiles(id) on delete cascade,
  seen_at timestamptz not null,          -- the last entry this note is about
  noted_at timestamptz not null default now(),
  primary key (member_id, seen_at)
);
alter table public.drift_notes enable row level security;
revoke all on public.drift_notes from anon, authenticated;

create or replace function public.member_last_seen(m uuid) returns timestamptz
language sql stable security definer set search_path = public as $$
  select greatest(
    (select max(b.at) from presence_beats b where b.member_id = m),
    (select max(r.read_at) from reads r where r.member_id = m),
    (select max(po.created_at) from posts po where po.author = m),
    (select p.joined_at from profiles p where p.id = m));
$$;
revoke all on function public.member_last_seen(uuid) from public, anon, authenticated;

create or replace function public.drift_check(silent boolean default false, days int default 21) returns int
language plpgsql security definer set search_path = public as $$
declare r record; k int := 0; lines text := ''; ids jsonb;
begin
  if not silent and public.is_quiet() then return 0; end if;
  if not pg_try_advisory_xact_lock(hashtext('drift_check')) then return 0; end if;
  for r in
    select x.id, x.name, x.seen, (extract(epoch from now() - x.seen) / 86400)::int as d
    from (select p.id, p.name, public.member_last_seen(p.id) as seen from profiles p
          where p.removed_at is null and not p.is_admin and p.id <> '50d832e4-4cbe-47dd-9482-544e40d8c7e4'::uuid
            and p.name is distinct from 'לדעת את השם' and p.email not like '%.invalid') x
    where x.seen < now() - make_interval(days => days)
      and not exists (select 1 from drift_notes n where n.member_id = x.id and n.seen_at >= x.seen)
    order by x.seen
  loop
    if silent and r.d < 60 then continue; end if;
    insert into drift_notes (member_id, seen_at) values (r.id, r.seen) on conflict do nothing;
    if silent then continue; end if;
    k := k + 1;
    lines := lines || E'\n- ' || coalesce(r.name, 'חבר') || ' לא נכנס ' || r.d || ' ימים (מאז ' || to_char(r.seen at time zone 'Asia/Jerusalem', 'DD.MM') || ').';
  end loop;
  if k = 0 then return 0; end if;
  select jsonb_agg(p.id) into ids from profiles p where p.is_admin and p.removed_at is null and p.email not like '%.invalid';
  if ids is null then return k; end if;
  perform public.notice_call(jsonb_build_object(
    'subject', case when k = 1 then 'חבר שהתרחק' else k || ' חברים שהתרחקו' end || ' · לדעת',
    'text', 'שלום,' || E'\n' || lines || E'\n\n' || 'אולי כדאי לפנות ' || case when k = 1 then 'אליו' else 'אליהם' end
      || ' אישית. לחבר עצמו לא נשלח דבר. אם השקט יימשך, ״מתגעגעים״ האוטומטי יוצא אחרי 30 יום בלי כתיבה.',
    'members', ids, 'send', true));
  return k;
end $$;
revoke all on function public.drift_check(boolean, int) from public, anon, authenticated;

-- the base line: members far gone (over 60 days) are already in inactive_check's hands
select public.drift_check(true);

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('ladaat-drift', '0 7,8 * * 0-4', $c$select public.drift_check() where public.israel_hour() = 10$c$);
  end if;
end $$;

select 'עדכון 194 הותקן' as status;
