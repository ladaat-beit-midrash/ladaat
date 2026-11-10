-- לדעת · update 80: סגירת שלושה חורים בדרגה גבוהה מסריקת האבטחה (11.11.2026)
-- 1. חבר שההנהלה הסירה לא יכול להחזיר את עצמו: profiles.removed_at ו-removed_by נשמרים כמות שהם לכל מי שאינו מנהל.
-- 2. ההנהלה נשארת בעלת המילה בפיקוח:
--    • הודעה: הכותב לא יכול לבטל הסתרה שקטה (hidden_at, hidden_by), לא יכול לשחזר הודעה שנמחקה, ולא לזייף created_at או via_mail.
--      למחוק הודעה שלו הוא עדיין יכול, וכך גם deleted_by נרשם כמוחק עצמו.
--    • מקום: הבעלים לא יכול לשחזר מקום שנמחק ולא לשנות את ה-slug שלו. למחוק מקום שלו הוא עדיין יכול.
--    הערכים נשמרים בשקט במקום שגיאה, כדי שהשמירה הרגילה של הדף לא תיכשל.
-- 3. הערוץ החי "ladaat" (נוכחות, הקלדה, אות "hide") נפתח רק לחברים: כללים על realtime.messages. הדף עובר לערוץ פרטי (site\db.js),
--    ואחרי שהדף החדש באוויר אפשר לכבות בפרויקט את הערוצים הציבוריים לגמרי.
-- אפשר להריץ פעמיים. ביטול: update-80-revert.sql

create or replace function public.guard_profile()
returns trigger language plpgsql set search_path = public as $$
begin
  if not public.is_admin() and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    -- removal is the management's (member_decision): a member never clears or sets it on themself
    new.removed_at := old.removed_at;
    new.removed_by := old.removed_by;
  end if;
  if (new.is_admin is distinct from old.is_admin or new.is_inner is distinct from old.is_inner or new.email is distinct from old.email)
     and not public.is_admin() and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    raise exception 'רק הנהלת בית המדרש יכולה לשנות את זה';
  end if;
  return new;
end $$;

create or replace function public.guard_post()
returns trigger language plpgsql set search_path = public as $$
begin
  if (new.author is distinct from old.author or new.by_ai is distinct from old.by_ai or new.asked_by is distinct from old.asked_by)
     and not public.is_admin() and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    raise exception 'אי אפשר לשנות את כותב ההודעה';
  end if;
  if not public.is_admin() and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    new.hidden_at := old.hidden_at;     -- the management's silent hide stays
    new.hidden_by := old.hidden_by;
    new.via_mail := old.via_mail;
    new.created_at := old.created_at;
    if old.deleted then                 -- a removed message stays removed, and who removed it stays recorded
      new.deleted := true;
      new.deleted_by := old.deleted_by;
    elsif new.deleted then
      new.deleted_by := auth.uid();     -- the author removing their own message
    else
      new.deleted_by := old.deleted_by;
    end if;
  end if;
  return new;
end $$;

create or replace function public.guard_space()
returns trigger language plpgsql set search_path = public as $$
begin
  if (new.is_public is distinct from old.is_public or new.fixed is distinct from old.fixed
      or new.kind is distinct from old.kind or new.owner is distinct from old.owner)
     and not public.is_admin() and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    raise exception 'רק הנהלת בית המדרש יכולה לשנות את סוג המקום או להפוך אותו לציבורי';
  end if;
  if not public.is_admin() and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    new.slug := old.slug;
    if old.deleted_at is not null then  -- a deleted place stays deleted
      new.deleted_at := old.deleted_at;
      new.deleted_by := old.deleted_by;
    elsif new.deleted_at is not null then
      new.deleted_by := auth.uid();
    else
      new.deleted_by := old.deleted_by;
    end if;
  end if;
  return new;
end $$;

-- the live channel: only members may listen to it (presence, typing, the "hide" signal) or send on it
-- (realtime.messages has row security on already, and only its owner may change that)
drop policy if exists "ladaat members listen" on realtime.messages;
create policy "ladaat members listen" on realtime.messages for select to authenticated
  using (realtime.topic() = 'ladaat' and public.is_member());
drop policy if exists "ladaat members send" on realtime.messages;
create policy "ladaat members send" on realtime.messages for insert to authenticated
  with check (realtime.topic() = 'ladaat' and public.is_member());

select 'עדכון 80 הותקן' as status;
