-- update-295 (משה 27.12.2026): הודעה שנכתבה בלי חיבור נכנסת לפי השעה שבה הגיעה למסד.
--   חבר ששולח (auth.uid): created_at = שעת ההגעה, והשעה שהמחשב שלו נתן נשמרת ב-written_at (רק אם היא סבירה: לא יותר מ-5 דקות
--   קדימה ולא יותר מ-30 יום אחורה). האתר מציג ״נכתב ב-X · נכנס ב-Y״ רק כשההפרש יותר מ-5 דקות.
--   כתיבה של השרת (גשר המייל, ייבוא, בדיקות): כמו update-115.
--   הודעות ישנות לא זזות ואין להן written_at. עריכה לא משנה את written_at.
-- בטוח להריץ שוב. ביטול: update-295-revert.sql (מחזיר את update-115).
alter table public.posts add column if not exists written_at timestamptz;

create or replace function public.post_written_at() returns trigger
language plpgsql set search_path = public as $$
declare last_at timestamptz;
begin
  new.received_at := now();
  -- an upsert of a message that is already there: the update that follows keeps the stored times (guard_post, post_written_keep)
  if new.id is not null and exists (select 1 from posts p where p.id = new.id) then return new; end if;
  if auth.uid() is not null then
    new.written_at := case when new.created_at between now() - interval '30 days' and now() + interval '5 minutes' then new.created_at end;
    new.created_at := now();
    return new;
  end if;
  if new.created_at is null or new.created_at > now() + interval '5 minutes' or new.created_at < now() - interval '30 days' then
    new.created_at := now();
    return new;
  end if;
  if new.thread_id is not null then
    select max(p.created_at) into last_at from posts p where p.thread_id = new.thread_id;
  else
    select max(p.created_at) into last_at from posts p where p.space_id = new.space_id and p.thread_id is null;
  end if;
  if last_at is not null and new.created_at < last_at then new.created_at := now(); end if;
  return new;
end $$;

create or replace function public.post_written_keep() returns trigger
language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null then new.written_at := old.written_at; end if;
  return new;
end $$;
drop trigger if exists post_written_keep on public.posts;
create trigger post_written_keep before update on public.posts for each row execute function public.post_written_keep();

select 'עדכון 295 הותקן' as status;
