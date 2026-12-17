-- privacy-review:
-- update-275 (אבטחה וקוד, 17.12.2026): ״צפייה בלבד״ לחבר (משה: ״נכנס משתמש חדש בשם ישראל ק. אני רוצה שיהיה לו רק הרשאת צפייה, לא הרשאה לכתוב״).
--   • profiles.read_only (ברירת מחדל false). רק מנהל משנה אותה: guard_profile מסרב לחבר שמנסה לשנות אותה, גם לעצמו. העמודה לא ב-grant של הקריאה
--     (כמו prefs): החבר מקבל את המצב של עצמו ב-profile_private(), והמנהל את המצב של כולם.
--   • is_read_only(): האם auth.uid() במצב הזה. שרת (service_role), פונקציית cron ואורח (בלי auth.uid()) אינם נחסמים.
--   • guard_read_only(): טריגר ברמת הפקודה (פעם אחת לפקודה, לא לכל שורה) על כל טבלה ב-public שחבר יכול לכתוב אליה, בהוספה, עדכון ומחיקה.
--     הטריגר רץ גם כשהכתיבה באה מתוך פונקציית security definer (open_thread, poll_vote, delete_own_post ועוד): auth.uid() נשאר של החבר.
--     כך כל כתיבה של חבר בצפייה בלבד נחסמת במקום אחד, גם בפונקציה שנוספה אחרי העדכון הזה (הבדיקה read-only.js נכשלת על טבלה בלי טריגר).
--   • מותר לו: reads (״נקרא״), presence_beats ו-member_days (נוכחות), client_errors (דיווח שגיאת דפדפן), profiles (prefs, תמונה, הגדרות אישיות;
--     לא read_only), notifications (סימון ״נקרא״ בלבד: הוספה ומחיקה חסומות), threads.views (מונה הצפיות, thread_viewed).
--   • storage: מדיניות מגבילה (restrictive) על storage.objects: חבר בצפייה בלבד מעלה ומוחק רק בדלי photos (תמונת הפרופיל).
-- סדר: קודם העדכון הזה, אחריו הדף. בטוח להריץ שוב. ביטול: update-275-revert.sql.
begin;

alter table public.profiles add column if not exists read_only boolean not null default false;

create or replace function public.is_read_only() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select read_only from public.profiles where id = auth.uid()), false);
$$;
revoke execute on function public.is_read_only() from public, anon;
grant execute on function public.is_read_only() to authenticated;

create or replace function public.guard_read_only() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return null; end if;   -- the server, a scheduled job, a visitor: not a member's write
  -- the page's view counter (thread_viewed) is a read, and says so through this setting
  if tg_table_name = 'threads' and current_setting('ladaat.counting_view', true) = 'yes' then return null; end if;
  if public.is_read_only() then
    raise exception 'החשבון שלך פתוח לצפייה בלבד' using errcode = '42501';
  end if;
  return null;
end $$;
revoke execute on function public.guard_read_only() from public, anon, authenticated;

-- the rule for a member's own profile: read_only is the management's alone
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
      or new.read_only is distinct from old.read_only)
     and not public.is_admin() and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    raise exception 'רק הנהלת בית המדרש יכולה לשנות את זה';
  end if;
  return new;
end $$;

-- the trigger on every table a member can write to, except the ones a read-only member still uses (listed in the header above)
do $$ declare t text; begin
  for t in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relispartition
             and c.relname not in ('reads', 'presence_beats', 'member_days', 'client_errors', 'profiles', 'notifications')
  loop
    execute format('drop trigger if exists a_guard_read_only on public.%I', t);
    execute format('create trigger a_guard_read_only before insert or update or delete on public.%I for each statement execute function public.guard_read_only()', t);
  end loop;
end $$;
-- notifications: marking one as read (update) stays; making or deleting one does not
drop trigger if exists a_guard_read_only on public.notifications;
create trigger a_guard_read_only before insert or delete on public.notifications for each statement execute function public.guard_read_only();

-- files: a read-only member adds and removes only profile photos (the photos bucket)
drop policy if exists "read-only members write only photos" on storage.objects;
create policy "read-only members write only photos" on storage.objects as restrictive for all to authenticated
  using (bucket_id = 'photos' or not public.is_read_only()) with check (bucket_id = 'photos' or not public.is_read_only());

-- each member's own state, and the management's view of everyone's
drop function if exists public.profile_private();
create function public.profile_private()
returns table (id uuid, prefs jsonb, is_inner boolean, read_only boolean)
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
    case when p.id = me.uid or me.adm then p.read_only else false end
  from profiles p, me
  where me.uid is not null and public.is_member()
$$;
revoke execute on function public.profile_private() from public, anon;
grant execute on function public.profile_private() to authenticated;

commit;
select 'עדכון 275 הותקן' as status;
