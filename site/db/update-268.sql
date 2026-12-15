-- update-268 (ביצועים ה, 15.12.2026): ״להאיץ את ההתראות״. הכללים של notifications ו-reads קראו לפונקציות עם שורה אחת (sees_thread, note_hidden, can_see_space)
-- privacy-review: המנהל הראשי, 15.12.2026 (נסקר לפני ההרצה בחי).
-- privacy-test: privacy-leaks.js (notifications ו-reads: מקום סגור, תגית סגורה ודיון מוסתר נבדקים שם) ובדיקת השוויון בביצועים-ה.md: 22 חברים, אותן התראות לפני ואחרי. deleted_spaces ו-hidden_posts מחזירות מזהים בלבד, לא תוכן.
--   פעם לכל שורה, וכל קריאה כזו הריצה עוד קריאות מקוננות (thread_open_to > tags_open_to > tags_married, married_ok, is_admin...). בערך 1.5ms לשורה: חבר עם 500 התראות חיכה כחצי שנייה.
-- מה משתנה (ומה לא):
--   1. ב-notifications שלושת הכללים המגבילים (closed tags hide notes, notes of removed items are hidden, notes of unseen spaces are hidden) בודקים
--      חברות בקבוצה שמחושבת פעם אחת לשאילתה (hashed subplan), בדיוק כמו הכללים של posts מאז update-185:
--      private.closed_threads(), private.visible_spaces() ושתי קבוצות חדשות: private.deleted_spaces() ו-private.hidden_posts().
--      אותם תנאים בדיוק (דיון סגור לחבר, פריט שנמחק או הוסתר, מקום שהחבר לא רואה), רק מחושבים פעם אחת לשאילתה ולא לכל שורה.
--   2. ב-reads: ״chat partners see reads״ השווה sp.id::text ל-substr(key,3), ולכן אי אפשר היה להשתמש במפתח של spaces (סריקה של spaces לכל שורה).
--      עכשיו המפתח נבדק בצורה קנונית (אותיות קטנות ומקפים, וזו בדיוק הצורה ש-uuid::text מחזיר) וההשוואה היא על uuid, עם המפתח הראשי.
--      ״reads of unseen chats are hidden״ בודק ב-private.visible_spaces() במקום can_see_space לכל שורה.
--   3. sees_thread, note_hidden ו-can_see_space נכתבו מחדש כשאילתה אחת בלי קריאות מקוננות (הפונקציות עצמן נשארות: אותו שם, אותם פרמטרים,
--      STABLE SECURITY DEFINER, search_path=public). הן משמשות גם כללים אחרים (posts, threads, study_tracks, reactions, forum_digests).
--   4. שלושה אינדקסים חלקיים וקטנים, לקבוצות החדשות והקיימות של פריטים מוסתרים (אין בהם כמעט שורות): threads (deleted_at), posts (hidden_at), spaces (deleted_at).
-- privacy: מה שכל חבר רואה לא משתנה. נבדק באתר הניסיון: תמונת מצב של שלוש הפונקציות לכל 22 החברים מול כל דיון, מקום והודעה לפני ואחרי (זהה),
--   וגם סימני ההיכר (md5) של notifications ושל reads לכל חבר (זהים). privacy-leaks ו-sql-tests: ראו את הדוח.
-- בטוח להריץ שוב. ביטול: update-268-revert.sql.
begin;

-- קבוצות עזר, באותו אופן ובאותן הרשאות של update-185
create or replace function private.deleted_spaces() returns setof uuid
  language sql stable security definer set search_path = public as $$
  select sp.id from spaces sp where sp.deleted_at is not null;
$$;
create or replace function private.hidden_posts() returns setof uuid
  language sql stable security definer set search_path = public as $$
  select po.id from posts po where po.hidden_at is not null;
$$;
revoke all on function private.deleted_spaces(), private.hidden_posts() from public, anon;
grant execute on function private.deleted_spaces(), private.hidden_posts() to authenticated;

create index if not exists threads_deleted_idx on public.threads (id) where deleted_at is not null;
create index if not exists posts_hidden_idx on public.posts (id) where hidden_at is not null;
create index if not exists spaces_deleted_idx on public.spaces (id) where deleted_at is not null;

-- הפונקציות עם שורה אחת: אותה תוצאה, בלי קריאות מקוננות
create or replace function private.sees_thread(tid uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select not (coalesce((select th.tags from threads th where th.id = tid), '{}'::text[]) && (select private.closed_tags()));
$$;
create or replace function public.can_see_space(s uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from spaces sp
    where sp.id = s and sp.deleted_at is null
      and exists (select 1 from profiles me where me.id = auth.uid() and me.removed_at is null)
      and (not sp.married_only or public.married_ok(auth.uid()))
      and (
        sp.is_public
        or exists (select 1 from space_members m where m.space_id = sp.id and m.member_id = auth.uid())
        or (sp.fixed and exists (select 1 from profiles p where p.id = auth.uid() and p.is_inner))
      ));
$$;
create or replace function public.note_hidden(target jsonb) returns boolean
  language sql stable security definer set search_path = public as $$
  select case when coalesce(target->>'t', '') ~ '^[0-9a-f-]{36}$'
              then exists (select 1 from threads th where th.id = (target->>'t')::uuid and th.deleted_at is not null) else false end
      or case when coalesce(target->>'s', '') ~ '^[0-9a-f-]{36}$'
              then exists (select 1 from spaces sp where sp.id = (target->>'s')::uuid and sp.deleted_at is not null) else false end
      or case when coalesce(target->>'p', '') ~ '^[0-9a-f-]{36}$'
              then exists (select 1 from posts po where po.id = (target->>'p')::uuid and po.hidden_at is not null) else false end;
$$;

-- notifications: הכללים המגבילים, בקבוצות שמחושבות פעם אחת
alter policy "closed tags hide notes" on public.notifications using (
  coalesce(target->>'t', '') !~ '^[0-9a-f-]{36}$'
  or (target->>'t')::uuid not in (select private.closed_threads()));
alter policy "notes of removed items are hidden" on public.notifications using (
  (coalesce(target->>'t', '') !~ '^[0-9a-f-]{36}$' or (target->>'t')::uuid not in (select private.deleted_threads()))
  and (coalesce(target->>'s', '') !~ '^[0-9a-f-]{36}$' or (target->>'s')::uuid not in (select private.deleted_spaces()))
  and (coalesce(target->>'p', '') !~ '^[0-9a-f-]{36}$' or (target->>'p')::uuid not in (select private.hidden_posts())));
alter policy "notes of unseen spaces are hidden" on public.notifications using (
  coalesce(target->>'s', '') !~ '^[0-9a-f-]{36}$'
  or (target->>'s')::uuid in (select private.visible_spaces()));

-- reads
alter policy "chat partners see reads" on public.reads using (
  case when key ~ '^s:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then exists (
      select 1 from spaces sp
        join space_members mine on mine.space_id = sp.id and mine.member_id = (select auth.uid())
        join space_members theirs on theirs.space_id = sp.id and theirs.member_id = reads.member_id
       where sp.id = substr(reads.key, 3)::uuid and sp.kind = 'chat' and not sp.is_public and sp.deleted_at is null)
    else false end);
alter policy "reads of unseen chats are hidden" on public.reads using (
  case when key ~~ 's:%' and substr(key, 3) ~ '^[0-9a-f-]{36}$'
    then substr(key, 3)::uuid in (select private.visible_spaces())
    else true end);

commit;
select 'עדכון 268 הותקן: התראות ו-reads בקבוצות שמחושבות פעם אחת' as status;
