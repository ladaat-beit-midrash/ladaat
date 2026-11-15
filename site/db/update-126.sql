-- לדעת · update 126: מכסה אישית אוטומטית ל-AI (משה, 15.11.2026)
-- עד עכשיו כל חבר קיבל 15 פניות ביום, קבוע. מעכשיו המספר מחושב:
--   הקיבולת היומית של האתר: (daily פחות reserve) כפול מספר מפתחות Gemini.
--   daily ו-reserve מתוך settings.ai.limits, וברירת המחדל 450 ו-80. reserve נשמר למשימות האוטומטיות ולעוזר הקוד האתי.
--   מספר המפתחות לפי n_keys בקריאות של היומיים האחרונים (ai_gemini_calls).
--   מחלקים במספר החברים הפעילים ב-14 הימים האחרונים: נכנסו (presence_beats) או כתבו.
--   התוצאה בין 5 ל-300. כשיש יותר חברים, כל אחד מקבל פחות. כשנוסף מפתח, כל אחד מקבל יותר.
-- ההנהלה יכולה לקבוע מספר משלה: settings.ai.limits.perMemberFixed. כשהוא מוגדר, הוא קובע במקום החישוב.
-- הפונקציות (ai, related) והאתר קוראים את המספר מכאן. ההנהלה רואה בהגדרות ה-AI את המספר ואיך חושב.
-- אפשר להריץ פעמיים. ביטול: update-126-revert.sql

create or replace function public.ai_member_cap() returns jsonb
language sql stable security definer set search_path = public as $$
  with l as (select coalesce(value->'limits', '{}'::jsonb) as v from settings where key = 'ai'),
  p as (
    select coalesce(nullif((select v->>'daily' from l), '')::int, 450) as daily,
           coalesce(nullif((select v->>'reserve' from l), '')::int, 80) as reserve,
           nullif((select v->>'perMemberFixed' from l), '')::int as fixed,
           greatest(1, coalesce((select max(n_keys) from ai_gemini_calls where at > now() - interval '2 days'), 1)) as keys,
           greatest(1, (select count(*) from profiles pr where pr.removed_at is null
             and pr.id <> '50d832e4-4cbe-47dd-9482-544e40d8c7e4'::uuid
             and (exists (select 1 from presence_beats b where b.member_id = pr.id and b.at > now() - interval '14 days')
               or exists (select 1 from posts po where po.author = pr.id and po.created_at > now() - interval '14 days')))) as active
  )
  select jsonb_build_object(
    'cap', coalesce(fixed, least(300, greatest(5, floor(greatest(0, daily - reserve) * keys / active::numeric)::int))),
    'auto', least(300, greatest(5, floor(greatest(0, daily - reserve) * keys / active::numeric)::int)),
    'fixed', fixed, 'capacity', greatest(0, daily - reserve) * keys, 'keys', keys, 'active', active)
  from p;
$$;
revoke all on function public.ai_member_cap() from public, anon;
grant execute on function public.ai_member_cap() to authenticated, service_role;

select 'עדכון 126 הותקן' as status, public.ai_member_cap() as now;
