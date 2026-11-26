-- update-248 (המנהל, 27.11.2026, ביקורת המודלים הצולבת, משה: ״מאשר״): ההעדפות של חבר והחבורה הפנימית לא נקראות עוד בידי כל חבר.
-- עד עכשיו (update-85) כל חבר קרא את profiles.prefs של כולם (שמורים, תגיות במעקב, ביקורים, החלטות אישיות) ואת is_inner של כולם
-- (מי בחבורה הפנימית, שעליה כתוב בניהול ״הסימון לא גלוי לאיש״).
--   • שתי העמודות יורדות מה-grant. שאר העמודות נשארות כמו שהיו.
--   • profile_private(): לכל חבר, ה-prefs המלאים שלו עצמו; מחברים אחרים רק החתימה (sig), שמופיעה ממילא מתחת להודעות שלהם.
--     is_inner: החבר על עצמו; חבר בחבורה רואה את חבריו לחבורה (הם יחד בצ'אט שלה); כל אחר מקבל false.
--     הנהלה: הכול, כמו קודם (הניהול שומר את השורות של חברים אחרים, ובלי ה-prefs המלאים היה דורס אותם).
--   • השרת (service_role) והפונקציות security definer קוראים הכול כמו קודם. נבדק 27.11: אין מדיניות RLS ואין view שקוראים את העמודות האלה.
-- סדר: קודם הדף החדש (db.js קורא את profile_private, ובלעדיה קורא כמו קודם), ורק אחריו העדכון הזה.
-- בטוח להריץ שוב. ביטול: update-248-revert.sql.

create or replace function public.profile_private()
returns table (id uuid, prefs jsonb, is_inner boolean)
language sql stable security definer set search_path = public as $$
  with me as (
    select auth.uid() as uid, public.is_admin() as adm,
           exists (select 1 from profiles x where x.id = auth.uid() and x.is_inner) as inn
  )
  select p.id,
    case when p.id = me.uid or me.adm then coalesce(p.prefs, '{}'::jsonb)
         when jsonb_typeof(p.prefs->'sig') = 'string' then jsonb_build_object('sig', p.prefs->'sig')
         else '{}'::jsonb end,
    case when p.id = me.uid or me.adm or me.inn then coalesce(p.is_inner, false) else false end
  from profiles p, me
  where me.uid is not null and public.is_member()
$$;
revoke execute on function public.profile_private() from public, anon;
grant execute on function public.profile_private() to authenticated;

revoke select on public.profiles from anon, authenticated;
grant select (id, name, title, bio, background, photo_url, is_admin, joined_at, learning_now, no_rank, removed_at, removed_by)
  on public.profiles to anon, authenticated;

select 'עדכון 248 הותקן' as status;
