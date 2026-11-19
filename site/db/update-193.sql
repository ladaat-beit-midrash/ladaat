-- update-193: דוח עלויות חודשי למשה (משה, 19.11)
-- ב-1 בחודש ב-09:00 שעון ישראל יוצא מייל אחד מחשבון האתר אל המנהלים, דרך notice_call: מה עלה ה-AI בחודש שעבר ומי כיסה.
--   Claude: ai_usage.cost_usd (provider = 'claude'), בשקלים לפי settings.billing.fx. החברים כיסו: הקרדיטים שחויבו
--           (ai_usage.credits, קרדיט אחד = אגורה, settings.billing.agorot).
--   Gemini: מספר הקריאות של האתר (ai_usage) ושל כלי העובדים (aiteam_spend 'gemini:YYYY-MM-DD'). זה חינם.
--   Cerebras: ההוצאה המצטברת של כלי העובדים (aiteam_spend 'cerebras') מול התקרה של 4$.
--   החברים: מי שהשתמש ב-Claude, כמה עלה וכמה חויב. המנהלים וחשבון הבדיקה לא ברשימה, והעלות שלהם נספרת על משה.
--   העלות של משה: מה שהמנהלים וחשבון הבדיקה צרכו, ועוד מה שהחברים צרכו ולא כוסה בקרדיטים, ועוד מתנות קרדיט של החודש.
-- 1 בחודש שנופל בשבת או בחג: הדוח יוצא ביום הראשון אחרי זה, עד 7 בחודש. כל חודש נשלח פעם אחת (cost_reports).
-- לביטול: update-193-revert.sql.

create table if not exists public.cost_reports (period date primary key, sent_at timestamptz not null default now(), data jsonb);
alter table public.cost_reports enable row level security;
revoke all on public.cost_reports from anon, authenticated;

create or replace function public.cost_report(force boolean default false, dry boolean default false, month date default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  test uuid := '50d832e4-4cbe-47dd-9482-544e40d8c7e4';
  il date := (now() at time zone 'Asia/Jerusalem')::date;
  m0 date := coalesce(date_trunc('month', month)::date, (date_trunc('month', il) - interval '1 month')::date);   -- the month reported (or one asked for)
  t0 timestamptz := m0::timestamp at time zone 'Asia/Jerusalem';
  t1 timestamptz := (m0 + interval '1 month')::timestamp at time zone 'Asia/Jerusalem';
  b jsonb := coalesce((select value from settings where key = 'billing'), '{}');
  fx numeric := coalesce((b->>'fx')::numeric, 3.7);
  ag numeric := coalesce((b->>'agorot')::numeric, 1) / 100;            -- shekels per credit
  c record; mem text := ''; gem_site int; gem_team int; cer numeric; gifts int; paid numeric;
  moshe numeric; t text; ids jsonb; out jsonb;
begin
  if not force then
    if extract(day from il) > 7 or public.is_quiet() then return null; end if;
    if exists (select 1 from cost_reports where period = m0) then return null; end if;
  end if;
  select
    coalesce(sum(u.cost_usd), 0) * fx as all_ils,
    coalesce(sum(u.cost_usd) filter (where own), 0) * fx as own_ils,
    coalesce(sum(u.cost_usd) filter (where not own), 0) * fx as mem_ils,
    coalesce(sum(u.credits) filter (where not own), 0) * ag as mem_paid,
    count(distinct u.member_id) filter (where not own) as mem_n
  into c
  from (select u.*, (p.is_admin or u.member_id = test or p.name = 'לדעת את השם' or p.id is null) as own
        from ai_usage u left join profiles p on p.id = u.member_id
        where u.provider = 'claude' and u.created_at >= t0 and u.created_at < t1) u;
  -- each member who used Claude: cost and what was charged
  select coalesce(string_agg(x.line, E'\n' order by x.cost desc), '') into mem from (
    select '- ' || coalesce(p.name, 'חבר') || ': עלה ' || round(sum(u.cost_usd) * fx, 2) || ' ₪, חויב ' || round(sum(u.credits) * ag, 2) || ' ₪' as line,
      sum(u.cost_usd) as cost
    from ai_usage u join profiles p on p.id = u.member_id
    where u.provider = 'claude' and u.created_at >= t0 and u.created_at < t1
      and not p.is_admin and u.member_id <> test and p.name is distinct from 'לדעת את השם'
    group by p.id, p.name having sum(u.cost_usd) > 0) x;
  select count(*) into gem_site from ai_usage where provider = 'gemini' and created_at >= t0 and created_at < t1;
  select coalesce(sum(calls), 0) into gem_team from aiteam_spend
    where bucket ~ '^gemini:\d{4}-\d{2}-\d{2}$' and substr(bucket, 8)::date >= m0 and substr(bucket, 8)::date < (m0 + interval '1 month')::date;
  select amount into cer from aiteam_spend where bucket = 'cerebras';
  select coalesce(sum(g.credits), 0) into gifts from credit_gifts g join profiles p on p.id = g.member_id
    where g.created_at >= t0 and g.created_at < t1 and not p.is_admin and g.member_id <> test;
  select coalesce(sum(pu.amount_ils), 0) into paid from purchases pu join profiles p on p.id = pu.member_id
    where pu.created_at >= t0 and pu.created_at < t1 and not p.is_admin and pu.member_id <> test;
  moshe := round(c.own_ils + greatest(c.mem_ils - c.mem_paid, 0) + gifts * ag, 2);

  t := 'הדוח של ' || to_char(m0, 'MM.YYYY') || '.' || E'\n\n'
    || 'Claude: ' || round(c.all_ils, 2) || ' ₪ (' || round(c.all_ils / fx, 2) || '$).' || E'\n'
    || 'החברים (' || c.mem_n || '): צרכו ' || round(c.mem_ils, 2) || ' ₪, חויבו בקרדיטים ' || round(c.mem_paid, 2) || ' ₪.'
    || case when c.mem_n > 0 then ' לחבר בממוצע: ' || round(c.mem_ils / c.mem_n, 2) || ' ₪.' else '' end || E'\n'
    || 'החברים שילמו החודש (קניית קרדיטים): ' || round(paid, 2) || ' ₪.' || E'\n'
    || 'Gemini: ' || gem_site || ' קריאות של האתר ו-' || gem_team || ' של כלי העובדים, בחינם.' || E'\n'
    || 'Cerebras (כלי העובדים): ' || round(coalesce(cer, 0), 2) || '$ מצטבר, מתוך תקרה של 4$, בלי חיוב.'
    || case when mem <> '' then E'\n\nלפי חבר:\n' || mem else '' end
    || E'\n\n' || case when moshe = 0 then 'העלות שלך החודש: 0 ₪, כמו שקבעת.'
       else 'העלות שלך החודש: ' || moshe || ' ₪. '
         || concat_ws(', ',
              case when c.own_ils > 0 then round(c.own_ils, 2) || ' ₪ שימוש של ההנהלה וחשבון הבדיקה' end,
              case when c.mem_ils > c.mem_paid then round(c.mem_ils - c.mem_paid, 2) || ' ₪ שימוש של חברים שלא כוסה בקרדיטים' end,
              case when gifts > 0 then gifts || ' קרדיטים במתנה (' || round(gifts * ag, 2) || ' ₪)' end) || '.' end;
  out := jsonb_build_object('period', m0, 'claude_ils', round(c.all_ils, 2), 'members_ils', round(c.mem_ils, 2), 'members_paid', round(c.mem_paid, 2),
    'moshe_ils', moshe, 'gemini', gem_site + gem_team, 'text', t);
  if dry then return out; end if;
  select jsonb_agg(p.id) into ids from profiles p where p.is_admin and p.removed_at is null and p.email not like '%.invalid';
  if ids is null then return null; end if;
  insert into cost_reports (period, data) values (m0, out) on conflict (period) do update set sent_at = now(), data = excluded.data;
  perform public.notice_call(jsonb_build_object('subject', 'עלויות ״לדעת״ · ' || to_char(m0, 'MM.YYYY'), 'text', t, 'members', ids, 'send', true));
  return out;
end $$;
revoke all on function public.cost_report(boolean, boolean, date) from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('ladaat-cost-report', '0 6,7 1-7 * *', $c$select public.cost_report() where public.israel_hour() = 9$c$);
  end if;
end $$;

select 'עדכון 193 הותקן' as status;
