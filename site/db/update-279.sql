-- privacy: אין כאן טקסט של תוכן ואין התראה: hidden_ids ו-presence_beat מחזירות מזהים של חברים בלבד, ולא נוגעות בדיונים, בהודעות או במקומות סגורים, ולכן אין מה לבדוק מול member_sees_space או thread_open_to.
-- privacy-test: site/tools/tests/privacy-leaks.js, hiddenMember() (חבר אחר מקבל רק מזהים לסינון, המוסתר לא ב״באתר עכשיו״ אצלו, הסימון לא נקרא ולא נכתב בידי חבר, מבקר מבחוץ לא מקבל כלום). לא נסקר עדיין בידי ״אבטחה ופרטיות״.
-- privacy-review: המנהל, 18.12.2026: מזהים בלבד לחבר; hidden לא ב-grant הקריאה של profiles; profile_private מחזירה אותו להנהלה בלבד; guard_profile חוסם שינוי בידי חבר. הבסיס תואם לחי (guard_profile, presence_beat, profile_private).
-- update-279 (ניהול א, 18.12.2026): ״מוסתר״ לחבר (משה: ״ההנהלה מסמנת חבר, והוא לא מופיע לשאר החברים״). נפרד מ״צפייה בלבד״ (update-275), באותו אופן.
--   • profiles.hidden (ברירת מחדל false). רק מנהל משנה אותה: guard_profile מסרב לחבר שמנסה, גם לעצמו. העמודה לא ב-grant של הקריאה (כמו read_only):
--     profile_private() מחזירה אותה להנהלה בלבד, ולחבר המוסתר עצמו לא. הוא אינו יודע שהוא מוסתר, והאתר שלו נראה כרגיל.
--   • hidden_ids(): מה שהדף צריך כדי לסנן, ותו לא: מזהים בלבד (בלי שם, בלי תאריך, בלי כל שדה אחר). להנהלה: כל המוסתרים. לחבר אחר: המוסתרים חוץ
--     מעצמו (כך הוא ממשיך לראות את עצמו ברשימות). לאורח, או למי שאינו חבר: כלום.
--   • presence_beat(): מי שאינו בהנהלה לא מקבל בחזרה מוסתר (חוץ מעצמו); ההנהלה מקבלת את כולם.
--   • מה לא משתנה: ההודעות שלו, השם עליהן והגישה שלו לכל מה שרשאי. זה על הרשימות בלבד: רשימת החברים, ״באתר עכשיו״, תיוג ובחירת משתתפים.
-- בטוח להריץ שוב. ביטול: update-279-revert.sql.
begin;

alter table public.profiles add column if not exists hidden boolean not null default false;

create or replace function public.guard_profile()
returns trigger language plpgsql set search_path = public as $$
begin
  if not public.is_admin() and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    -- removal is the management's (member_decision): a member never clears or sets it on themself
    new.removed_at := old.removed_at;
    new.removed_by := old.removed_by;
    new.joined_at := old.joined_at;     -- seniority is not the member's to change
  end if;
  if (new.is_admin is distinct from old.is_admin or new.is_inner is distinct from old.is_inner or new.email is distinct from old.email
      or new.read_only is distinct from old.read_only or new.hidden is distinct from old.hidden)
     and not public.is_admin() and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    raise exception 'רק הנהלת בית המדרש יכולה לשנות את זה';
  end if;
  return new;
end $$;

-- each member's own state, and the management's view of everyone's (hidden: the management only)
drop function if exists public.profile_private();
create function public.profile_private()
returns table (id uuid, prefs jsonb, is_inner boolean, read_only boolean, hidden boolean)
language sql stable security definer set search_path = public as $$
  with me as (
    select auth.uid() as uid, public.is_admin() as adm,
           exists (select 1 from profiles x where x.id = auth.uid() and x.is_inner) as inn
  )
  select p.id,
    case when p.id = me.uid or me.adm then coalesce(p.prefs, '{}'::jsonb)
         when jsonb_typeof(p.prefs->'sig') = 'string' then jsonb_build_object('sig', p.prefs->'sig')
         else '{}'::jsonb end,
    case when p.id = me.uid or me.adm or me.inn then coalesce(p.is_inner, false) else false end,
    case when p.id = me.uid or me.adm then p.read_only else false end,
    case when me.adm then p.hidden else null end
  from profiles p, me
  where me.uid is not null and public.is_member()
$$;
revoke execute on function public.profile_private() from public, anon;
grant execute on function public.profile_private() to authenticated;

-- what the page needs to leave a hidden member out of the lists: ids only
create or replace function public.hidden_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select p.id from public.profiles p
  where p.hidden and public.is_member() and (public.is_admin() or p.id <> auth.uid())
$$;
revoke execute on function public.hidden_ids() from public, anon;
grant execute on function public.hidden_ids() to authenticated;

-- "who is on the site now": a hidden member is not in the answer for anyone but the management (and himself)
create or replace function public.presence_beat() returns setof uuid
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.is_member() then return; end if;
  insert into public.presence_beats (member_id, at) values (auth.uid(), now())
    on conflict (member_id) do update set at = now();
  return query select b.member_id from public.presence_beats b
    where b.at > now() - interval '150 seconds'
      and (public.is_admin() or b.member_id = auth.uid() or not exists (select 1 from public.profiles h where h.id = b.member_id and h.hidden));
end $$;

commit;
select 'עדכון 279 הותקן' as status;
