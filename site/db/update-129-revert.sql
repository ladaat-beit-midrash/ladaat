-- לדעת · ביטול update 129: inactive_check חוזרת לצורה החיה שלפני העדכון (מייל אחרי 30 יום בלי כתיבה)
CREATE OR REPLACE FUNCTION public.inactive_check()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  cfg jsonb := coalesce((select value from settings where key = 'inactive'), '{}');
  warn int := greatest(coalesce((cfg->>'warn')::int, 30), 7);
  alert int := greatest(coalesce((cfg->>'alert')::int, 60), warn + 1);
  link text := coalesce(cfg->>'link', 'https://divine-sunset-7d29.ml364412435.workers.dev/');
  m record; mails int := 0; notices int := 0;
begin
  for m in
    select p.id, p.name, coalesce((select max(x.created_at) from posts x where x.author = p.id), p.joined_at, now()) as last_at
    from profiles p
    -- the system's test account (l364412435@gmail.com, shown as לדעת את הוי"ה) by its id, and by the name it had
    where p.removed_at is null and p.id <> '50d832e4-4cbe-47dd-9482-544e40d8c7e4' and p.name is distinct from 'לדעת את השם'
  loop
    -- 1. the warm word, once per silence
    if m.last_at < now() - make_interval(days => warn)
       and not exists (select 1 from inactive_notes n where n.member_id = m.id and n.kind = 'warn' and n.at > m.last_at) then
      perform public.notice_call(jsonb_build_object(
        'subject', 'מתגעגעים אליך בבית המדרש',
        'text', 'שלום ' || split_part(coalesce(m.name, ''), ' ', 1) || ',' || E'\n\n' ||
          'מה שלומך? מתגעגעים אליך בבית המדרש. כבר זמן מה לא שמענו ממך, ודבריך חסרים לנו.' || E'\n\n' ||
          'נשמח לראותך שוב: ' || link || E'\n\n' || 'בברכה,' || E'\n' || 'בית המדרש לדעת',
        'members', jsonb_build_array(m.id), 'send', true));   -- without send:true the mail function only rehearses
      insert into inactive_notes (member_id, kind, days) values (m.id, 'warn', extract(day from now() - m.last_at)::int);
      mails := mails + 1;
    end if;
    -- 2. the management decides, once per silence
    if m.last_at < now() - make_interval(days => alert)
       and not exists (select 1 from inactive_notes n where n.member_id = m.id and n.kind = 'alert' and n.at > m.last_at) then
      insert into inactive_notes (member_id, kind, days) values (m.id, 'alert', extract(day from now() - m.last_at)::int);
      insert into notifications (to_member, kind, text, target)
        select a.id, 'admin', coalesce(m.name, 'חבר') || ' לא כתב ' || extract(day from now() - m.last_at)::int || ' ימים. אפשר להשאיר או להסיר, בניהול.', jsonb_build_object('admin', 'inactive')
        from profiles a where a.is_admin and a.removed_at is null;
      insert into admin_log (by_member, text) values (null, 'חבר לא כותב ' || alert || ' ימים: ' || coalesce(m.name, '') || ' (ממתין להחלטה בניהול)');
      notices := notices + 1;
    end if;
  end loop;
  return jsonb_build_object('mails', mails, 'notices', notices);
end $function$;
revoke all on function public.inactive_check() from public, anon, authenticated;
drop function if exists public.missed_discussions(timestamptz, int);
drop function if exists public.member_last_seen(uuid);
delete from public.inactive_notes where kind in ('missed', 'digest');
alter table public.inactive_notes drop constraint if exists inactive_notes_kind_check;
alter table public.inactive_notes add constraint inactive_notes_kind_check check (kind in ('warn', 'alert'));
select 'עדכון 129 בוטל' as status;
