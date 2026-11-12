-- לדעת · update 105: כל חבר כותב מעט על עצמו (12.11.2026, משה)
--  1. profile_ok(m): לחבר יש גם "מה עשית בחיים" (background) וגם "כמה מילים על עצמך" (bio). ההנהלה וחשבון הבדיקה של משה פטורים.
--     my_profile_needed(): לחבר המחובר, האם עליו להשלים (האתר פותח חלון שאי אפשר לסגור עד שהוא שומר). זה נקבע בשרת.
--  2. בקשת הצטרפות חדשה (רגילה או בהזמנה) חייבת את שני השדות. לבקשות ישנות זה לא נוגע (NOT VALID).
--  3. מי שעוד לא השלים לא יכול לכתוב הודעה או לפתוח דיון, גם אם יעקוף את החלון מהקונסול (כלל RLS מגביל).
--     השמירה עצמה עוברת בכלל הקיים של עדכון הפרופיל של החבר עצמו.
-- אפשר להריץ פעמיים. ביטול: update-105-revert.sql

-- 1 --------------------------------------------------------------------------------------------------------
create or replace function public.profile_ok(m uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select p.is_admin
                        or p.id = '50d832e4-4cbe-47dd-9482-544e40d8c7e4'
                        or (char_length(btrim(coalesce(p.bio, ''))) > 0 and char_length(btrim(coalesce(p.background, ''))) > 0)
                     from profiles p where p.id = m), true);
$$;
revoke all on function public.profile_ok(uuid) from public, anon;
grant execute on function public.profile_ok(uuid) to authenticated;

create or replace function public.my_profile_needed() returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and public.is_member() and not public.profile_ok(auth.uid());
$$;
revoke all on function public.my_profile_needed() from public, anon;
grant execute on function public.my_profile_needed() to authenticated;

-- 2 --------------------------------------------------------------------------------------------------------
alter table public.applications drop constraint if exists applications_about_me;
alter table public.applications add constraint applications_about_me
  check (char_length(btrim(coalesce(bio, ''))) > 0 and char_length(btrim(coalesce(background, ''))) > 0) not valid;

-- 3 --------------------------------------------------------------------------------------------------------
drop policy if exists "write only with a full profile" on public.posts;
create policy "write only with a full profile" on public.posts as restrictive for insert to authenticated with check (public.profile_ok(auth.uid()));
drop policy if exists "open only with a full profile" on public.threads;
create policy "open only with a full profile" on public.threads as restrictive for insert to authenticated with check (public.profile_ok(auth.uid()));

select 'עדכון 105 הותקן' as status;
