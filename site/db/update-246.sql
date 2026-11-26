-- update-246 (המנהל, 26.11.2026): ״מתי כל חבר היה באתר״ בדף הניהול, מתעדכן בכל כניסה (משה: ״תפתח בהנהלה גרף כמו שעשית על נוכחות,
-- מי נכנס ומתי… שיתעדכן לפי מתי שאני אכנס״).
-- admin_member_activity(p_days): לכל חבר פעיל, כמה פעולות עשה בכל יום (קריאת דיון, הודעה, סימון), מתי היה לאחרונה, וכמה הודעות כתב
-- בסך הכול. רק מספרים וזמנים, בלי תוכן. מנהלים בלבד. בלי חשבון הבדיקה ובלי חשבונות הבדיקה של אתר הבדיקה.
-- בטוח להריץ שוב. ביטול: update-246-revert.sql.
create or replace function public.admin_member_activity(p_days int default 30) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d int := greatest(7, least(coalesce(p_days, 30), 90)); out jsonb;
begin
  if not exists (select 1 from profiles where id = auth.uid() and is_admin and removed_at is null) then
    raise exception 'הנהלת בית המדרש בלבד' using errcode = '42501';
  end if;
  with act as (
    select member_id m, read_at t from reads where read_at > now() - make_interval(days => d + 1)
    union all select author, created_at from posts where author is not null and created_at > now() - make_interval(days => d + 1)
    union all select member_id, created_at from reactions where created_at > now() - make_interval(days => d + 1)),
  byday as (select m, (t at time zone 'Asia/Jerusalem')::date dd, count(*) n from act group by 1, 2),
  mem as (
    select p.id, p.name, p.joined_at from profiles p
     where p.removed_at is null and p.id <> '50d832e4-4cbe-47dd-9482-544e40d8c7e4'
       and coalesce(p.email, '') not like '%.invalid' and coalesce(p.email, '') not like '%@ladaat-demo.example')
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', mem.id, 'name', mem.name, 'joined', mem.joined_at,
           'last', (select max(t) from act where act.m = mem.id),
           'days', coalesce((select jsonb_object_agg(dd, n) from byday where byday.m = mem.id), '{}'::jsonb),
           'posts', (select count(*) from posts where posts.author = mem.id and not coalesce(posts.deleted, false)))
         order by (select max(t) from act where act.m = mem.id) desc nulls last), '[]'::jsonb)
    into out from mem;
  return out;
end $$;
revoke all on function public.admin_member_activity(int) from public, anon;
grant execute on function public.admin_member_activity(int) to authenticated;
select 'עדכון 246 הותקן: מתי כל חבר היה באתר, בדף הניהול' as status;
