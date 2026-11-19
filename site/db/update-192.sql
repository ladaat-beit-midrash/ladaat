-- update-192: התראה תוך שעה על תקלה חמורה שחבר נתקל בה (משה, 19.11)
-- כל רבע שעה serious_scan() קורא את client_errors של שלושת הימים האחרונים ומחפש שלושה סוגים בלבד:
--   כניסה: "[join] sign-in ·" / "[join] set password ·" (גם של מבקר, "[visitor] "); סיסמה שגויה לא נרשמת בכלל (31-live).
--   שמירה: "[save …" ו-"[upload …", חוץ מ"save waiting for connection" (אין רשת, נשמר אחר כך), "save blocked by the member's filter"
--          (הסינון אצל החבר) ו"save reads" (סימון שנקרא, לא תוכן של חבר).
--   טעינה: "[load …".
-- ובכל סוג: לא נפילת רשת (Failed to fetch, timeout, abort, דף של סינון וכו'). זה כבר מטופל באתר ולא נחשב תקלה.
-- קבוצה חדשה (bug_signature) מקבלת מייל אחד: נכתב אחד לכל הקבוצות החדשות של הריצה, דרך notice_call ומחשבון האתר, לכל המנהלים.
-- הקבוצה נרשמת ב-serious_alerts ולא נשלחת שוב, אלא אם חזרה אחרי שבוע של שקט.
-- שבת וחג: לא שולחים, והקבוצות מחכות לריצה הראשונה אחרי צאת השבת או החג. חריג: כניסה שנכשלה לשלושה אנשים שונים ויותר
-- בשעה האחרונה. אז נשלח urgent, והמייל עובר רק למנהלים (mail/index.ts).
-- בהתקנה: מה שכבר קיים נרשם כבסיס בלי מייל. לביטול: update-192-revert.sql.

create table if not exists public.serious_alerts (
  signature text primary key,
  kind text not null,
  sample text,
  n int not null default 0,
  members int not null default 0,
  first_seen timestamptz,
  last_seen timestamptz,
  mailed_at timestamptz,
  critical boolean not null default false
);
alter table public.serious_alerts enable row level security;
revoke all on public.serious_alerts from anon, authenticated;
drop policy if exists serious_alerts_admin on public.serious_alerts;
create policy serious_alerts_admin on public.serious_alerts for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin));
grant select on public.serious_alerts to authenticated;

create or replace function public.serious_scan(silent boolean default false) returns int
language plpgsql security definer set search_path = public as $$
declare
  g record; quiet boolean := public.is_quiet(); crit boolean := false; k int := 0; lines text := ''; ids jsonb;
begin
  if not pg_try_advisory_xact_lock(hashtext('serious_scan')) then return 0; end if;
  for g in
    with e as (
      select ce.member_id, ce.place, ce.created_at, regexp_replace(ce.message, '^\[visitor\] ', '') as m
      from client_errors ce where ce.created_at > now() - interval '3 days'
    ), s as (
      select e.*, case
          when m ~ '^\[join\] (sign-in|set password) ·' then 'signin'
          when m ~ '^\[(save|upload) ' and m !~ '^\[save (waiting for connection|blocked by|reads )' then 'save'
          when m ~ '^\[load ' then 'load' end as kind
      from e
      where m !~* '(failed to fetch|networkerror|load failed|timeout|timed out|abort|<html|err_|network|offline)'
    )
    select s.kind, public.bug_signature(s.m) as sig, count(*)::int as n,
      count(distinct coalesce(s.member_id::text, s.place))::int as who,
      count(distinct coalesce(s.member_id::text, s.place)) filter (where s.created_at > now() - interval '1 hour')::int as who1h,
      min(s.created_at) as f, max(s.created_at) as l, (array_agg(s.m order by s.created_at desc))[1] as sample
    from s where s.kind is not null group by 1, 2
  loop
    -- already told, unless it came back after a quiet week
    if exists (select 1 from serious_alerts a where a.signature = g.sig and a.mailed_at is not null
               and (a.mailed_at > now() - interval '7 days' or g.l <= a.mailed_at)) then
      update serious_alerts set n = g.n, members = g.who, last_seen = g.l where signature = g.sig;
      continue;
    end if;
    -- Shabbat and Yom Tov: only sign-in broken for many waits for no one
    if quiet and not silent and not (g.kind = 'signin' and g.who1h >= 3) then continue; end if;
    crit := crit or (g.kind = 'signin' and g.who1h >= 3);
    insert into serious_alerts as a (signature, kind, sample, n, members, first_seen, last_seen, mailed_at, critical)
      values (g.sig, g.kind, left(g.sample, 300), g.n, g.who, g.f, g.l, now(), g.kind = 'signin' and g.who1h >= 3)
    on conflict (signature) do update set sample = excluded.sample, n = excluded.n, members = excluded.members,
      last_seen = excluded.last_seen, mailed_at = now(), critical = excluded.critical;
    k := k + 1;
    if k <= 8 then
      lines := lines || E'\n\n' || case g.kind when 'signin' then 'כניסה לאתר נכשלה' when 'save' then 'שמירה נכשלה' else 'טעינה נכשלה' end
        || ' · ' || g.n || ' פעמים, אצל ' || g.who || ' (חברים או מבקרים) · לאחרונה ' || to_char(g.l at time zone 'Asia/Jerusalem', 'DD.MM HH24:MI')
        || E'\n' || left(g.sample, 200);
    end if;
  end loop;
  if k = 0 or silent then return k; end if;
  select jsonb_agg(p.id) into ids from profiles p where p.is_admin and p.removed_at is null and p.email not like '%.invalid';
  if ids is null then return k; end if;
  perform public.notice_call(jsonb_build_object(
    'subject', case when crit then 'דחוף: הכניסה לאתר נכשלת' else 'תקלה באתר: ' || k || (case when k = 1 then ' בעיה חדשה' else ' בעיות חדשות' end) end,
    'text', 'נמצאה תקלה שחבר נתקל בה באתר ״לדעת״.' || lines
      || case when k > 8 then E'\n\nועוד ' || (k - 8) || '.' else '' end
      || E'\n\nהפרטים המלאים בניהול, תחת ״תקלות״, וב-client_errors.',
    'members', ids, 'send', true, 'urgent', quiet));
  return k;
end $$;
revoke all on function public.serious_scan(boolean) from public, anon, authenticated;

-- the base line: what already exists is not news
select public.serious_scan(true);

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('ladaat-serious-scan', '7-59/15 * * * *', $c$select public.serious_scan()$c$);
  end if;
end $$;

select 'עדכון 192 הותקן' as status;
