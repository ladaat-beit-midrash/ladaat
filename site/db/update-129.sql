-- לדעת · update 129: "שקט מכובד" (15.11.2026, משה אישר שילוב)
-- במקום המייל אחרי 30 יום בלי כתיבה:
--  1. אחרי 60 יום שבהם החבר לא היה באתר (לא כתב, לא קרא ולא הופיע כנוכח): מכתב קצר וחם אחד, ״התגעגענו אליך״, ביחיד.
--  2. אם עדיין כלום, עוד 30 יום אחרי המכתב: מכתב אחד עם ארבעה דיונים טובים מהזמן שהוא לא היה. רק מהפורומים הפתוחים,
--     בלי תוכן לנשואים ובלי תגיות סגורות, כמו בסיכום השבועי. הדיונים נבחרים לפי מספר ההודעות בזמן הזה.
--  3. אחר כך שקט: אין עוד מיילים עד שהחבר חוזר. חזרה מתחילה את הספירה מחדש.
-- ההתראה להנהלה (alert, כמו בעדכון 66) נשארת, לפי ימים בלי כתיבה. חשבונות ניסיון (no_rank) וחשבון המערכת לא מקבלים מכתבים.
-- הימים הם הגדרה: settings "inactive" = { "miss": 60, "later": 30, "alert": 60 }. אפשר להריץ פעמיים. ביטול: update-129-revert.sql

alter table public.inactive_notes drop constraint if exists inactive_notes_kind_check;
alter table public.inactive_notes add constraint inactive_notes_kind_check check (kind in ('warn', 'alert', 'missed', 'digest'));

-- the last time the member was here at all: wrote, read something, or was seen present (presence_beats), or signed in
create or replace function public.member_last_seen(m uuid) returns timestamptz
language sql stable security definer set search_path = public as $$
  select greatest(
    (select max(created_at) from posts where author = m),
    (select max(read_at) from reads where member_id = m),
    (select max(at) from presence_beats where member_id = m),
    (select last_sign_in_at from auth.users where id = m),
    (select joined_at from profiles where id = m));
$$;
revoke all on function public.member_last_seen(uuid) from public, anon, authenticated;

-- four good discussions since the member was last here: the open forums only, by how many messages they had in that time
create or replace function public.missed_discussions(since timestamptz, n int default 4)
returns table (id uuid, title text, msgs int)
language sql stable security definer set search_path = public as $$
  select th.id, th.title, count(po.id)::int
  from threads th
  join spaces sp on sp.id = th.space_id
  join posts po on po.thread_id = th.id and po.created_at >= since and not po.deleted and po.hidden_at is null
  where th.deleted_at is null and sp.kind = 'forum' and sp.is_public and not sp.married_only and sp.circle is null and sp.deleted_at is null
    and not public.tags_married(th.tags)
    and not exists (select 1 from categories c where c.restricted and c.name = any(th.tags))
  group by th.id, th.title
  order by count(po.id) desc, max(po.created_at) desc
  limit n;
$$;
revoke all on function public.missed_discussions(timestamptz, int) from public, anon, authenticated;

create or replace function public.inactive_check() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  cfg jsonb := coalesce((select value from settings where key = 'inactive'), '{}');
  miss int := greatest(coalesce((cfg->>'miss')::int, 60), 14);
  later int := greatest(coalesce((cfg->>'later')::int, 30), 7);
  alert int := greatest(coalesce((cfg->>'alert')::int, 60), 14);
  link text := coalesce(cfg->>'link', 'https://divine-sunset-7d29.ml364412435.workers.dev/');
  m record; mails int := 0; notices int := 0; first_at timestamptz; list text;
begin
  for m in
    select p.id, p.name, public.member_last_seen(p.id) as seen_at,
           coalesce((select max(x.created_at) from posts x where x.author = p.id), p.joined_at, now()) as wrote_at
    from profiles p
    -- the system's test account and every test account (no_rank) never get these letters
    where p.removed_at is null and not coalesce(p.no_rank, false)
      and p.id <> '50d832e4-4cbe-47dd-9482-544e40d8c7e4' and p.name is distinct from 'לדעת את השם'
  loop
    -- 1. "התגעגענו אליך", once per absence
    if m.seen_at < now() - make_interval(days => miss)
       and not exists (select 1 from inactive_notes n where n.member_id = m.id and n.kind = 'missed' and n.at > m.seen_at) then
      perform public.notice_call(jsonb_build_object(
        'subject', 'התגעגענו אליך',
        'text', 'שלום ' || split_part(coalesce(m.name, ''), ' ', 1) || ',' || E'\n\n' ||
          'התגעגענו אליך בבית המדרש. אין כאן שום חובה, רק רצינו שתדע שהמקום שלך שמור, ושנשמח לראות אותך.' || E'\n\n' ||
          link || E'\n\n' || 'בברכה,' || E'\n' || 'בית המדרש לדעת',
        'members', jsonb_build_array(m.id), 'send', true));   -- without send:true the mail function only rehearses
      insert into inactive_notes (member_id, kind, days) values (m.id, 'missed', extract(day from now() - m.seen_at)::int);
      mails := mails + 1;
    -- 2. still nothing, a while after that letter: one letter with four good discussions from the time away; then quiet
    elsif m.seen_at < now() - make_interval(days => miss)
       and not exists (select 1 from inactive_notes n where n.member_id = m.id and n.kind = 'digest' and n.at > m.seen_at) then
      select max(n.at) into first_at from inactive_notes n where n.member_id = m.id and n.kind = 'missed' and n.at > m.seen_at;
      if first_at is not null and first_at < now() - make_interval(days => later) then
        select string_agg('• ' || d.title || E'\n  ' || link || '#t-' || d.id, E'\n') into list from public.missed_discussions(m.seen_at, 4) d;
        if list is not null then
          perform public.notice_call(jsonb_build_object(
            'subject', 'כמה דיונים מהזמן שלא היית',
            'text', 'שלום ' || split_part(coalesce(m.name, ''), ' ', 1) || ',' || E'\n\n' ||
              'בזמן שלא היית, אלה הדיונים שהכי דיברו בהם בבית המדרש. אולי תמצא בהם משהו בשבילך:' || E'\n\n' || list || E'\n\n' ||
              'זה המכתב האחרון שנשלח אליך עד שתחזור. בברכה,' || E'\n' || 'בית המדרש לדעת',
            'members', jsonb_build_array(m.id), 'send', true));
          mails := mails + 1;
        end if;
        -- marked even when there was nothing to tell: then too the quiet begins
        insert into inactive_notes (member_id, kind, days) values (m.id, 'digest', extract(day from now() - m.seen_at)::int);
      end if;
    end if;
    -- 3. the management decides, once per silence in writing (as in update-66)
    if m.wrote_at < now() - make_interval(days => alert)
       and not exists (select 1 from inactive_notes n where n.member_id = m.id and n.kind = 'alert' and n.at > m.wrote_at) then
      insert into inactive_notes (member_id, kind, days) values (m.id, 'alert', extract(day from now() - m.wrote_at)::int);
      insert into notifications (to_member, kind, text, target)
        select a.id, 'admin', coalesce(m.name, 'חבר') || ' לא כתב ' || extract(day from now() - m.wrote_at)::int || ' ימים. אפשר להשאיר או להסיר, בניהול.', jsonb_build_object('admin', 'inactive')
        from profiles a where a.is_admin and a.removed_at is null;
      insert into admin_log (by_member, text) values (null, 'חבר לא כותב ' || alert || ' ימים: ' || coalesce(m.name, '') || ' (ממתין להחלטה בניהול)');
      notices := notices + 1;
    end if;
  end loop;
  return jsonb_build_object('mails', mails, 'notices', notices);
end $$;
revoke all on function public.inactive_check() from public, anon, authenticated;

select 'עדכון 129 הותקן' as status;
