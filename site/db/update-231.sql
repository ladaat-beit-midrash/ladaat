-- update-231 (עיצוב ודף הבית, 23.11.2026; משה: ״מאשר, תבנה את זה״, מבקשה של יוסי): הערות בשוליים שאפשר לערוך, ותגובות על הערה.
--   1. margin_notes.edited_at: כותב ההערה יכול לערוך את הטקסט שלה, ורק הוא. מנהל עדיין יכול למחוק, כמו קודם.
--      המשפט שההערה עליו, ההודעה והכותב לא משתנים בעריכה (guard). בהערה ערוכה האתר כותב ״נערך״.
--   2. margin_note_replies: תגובות על הערה, שרשור אחד שטוח בלי תגובה לתגובה, עד 500 תווים.
--      הקריאה: רק מי שרואה את ההערה, ולפי הכלל של margin_notes, שבודק את ההודעה ואת המקום שלה. לכן תגובה במקום פרטי לא יוצאת החוצה.
--      הכתיבה: רק בשם עצמך, על הערה שאתה רואה. המחיקה: של הכותב, או של מנהל.
--   3. התראה: כותב ההערה מקבל בפעמון התראה מסוג reply על התגובה הראשונה להערה שלו, כמו התראה על תשובה, חוץ מתגובה שלו עצמו.
--      note_send שולח רק למי שרואה את המקום (note_visible_to), כמו בשאר ההתראות.
-- אפשר להריץ פעמיים. ביטול: update-231-revert.sql

-- 1. editing a margin note: its writer only, its words only
alter table public.margin_notes add column if not exists edited_at timestamptz;
grant update on public.margin_notes to authenticated;
drop policy if exists "margin notes: my own words" on public.margin_notes;
create policy "margin notes: my own words" on public.margin_notes for update to authenticated
  using (author = auth.uid() and public.is_member())
  with check (author = auth.uid() and public.is_member());

create or replace function public.margin_notes_edit_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.id is distinct from old.id or new.post_id is distinct from old.post_id or new.author is distinct from old.author then
    raise exception 'only the words of a margin note may change' using errcode = '42501';
  end if;
  -- the sentence and the time it was written stay as they were (the page sends its own copy of both, the time to the millisecond only)
  new.quote := old.quote; new.created_at := old.created_at;
  new.text := btrim(new.text);
  if new.text is distinct from old.text then new.edited_at := now(); else new.edited_at := old.edited_at; end if;
  return new;
end $$;
revoke execute on function public.margin_notes_edit_guard() from public, anon, authenticated;
drop trigger if exists margin_notes_edit_guard on public.margin_notes;
create trigger margin_notes_edit_guard before update on public.margin_notes for each row execute function public.margin_notes_edit_guard();

-- 2. replies on a margin note
create table if not exists public.margin_note_replies (
  id          uuid primary key default gen_random_uuid(),
  note_id     uuid not null references public.margin_notes(id) on delete cascade,
  author      uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  text        text not null check (char_length(btrim(text)) between 1 and 500),
  created_at  timestamptz not null default now()
);
create index if not exists margin_note_replies_note on public.margin_note_replies (note_id, created_at);
alter table public.margin_note_replies enable row level security;
revoke all on public.margin_note_replies from anon, public;
grant select, insert, delete on public.margin_note_replies to authenticated;

-- the note is read through its own rule (who may see its message and its place), so a reply on a note one may not see stays hidden
drop policy if exists "margin replies: who sees the note" on public.margin_note_replies;
create policy "margin replies: who sees the note" on public.margin_note_replies for select to authenticated
  using (public.is_member() and exists (select 1 from public.margin_notes n where n.id = note_id));
drop policy if exists "margin replies: in my own name" on public.margin_note_replies;
create policy "margin replies: in my own name" on public.margin_note_replies for insert to authenticated
  with check (author = auth.uid() and public.is_member() and exists (select 1 from public.margin_notes n where n.id = note_id));
drop policy if exists "margin replies: mine or the management" on public.margin_note_replies;
create policy "margin replies: mine or the management" on public.margin_note_replies for delete to authenticated
  using (author = auth.uid() or public.is_admin());

create or replace function public.margin_replies_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from margin_note_replies where author = new.author and created_at > now() - interval '1 day') >= 200 then
    raise exception 'too many today' using errcode = '22023';
  end if;
  new.text := btrim(new.text); new.created_at := now();
  return new;
end $$;
revoke execute on function public.margin_replies_guard() from public, anon, authenticated;
drop trigger if exists margin_replies_guard on public.margin_note_replies;
create trigger margin_replies_guard before insert on public.margin_note_replies for each row execute function public.margin_replies_guard();

-- 3. the note's writer hears of the first reply, as of a reply to his message
create or replace function public.notes_on_margin_reply() returns trigger
language plpgsql security definer set search_path = public as $$
declare mn record; po record; who text; th_title text;
begin
  if auth.uid() is null then return new; end if;
  select n.id, n.author, n.post_id into mn from margin_notes n where n.id = new.note_id;
  if mn.id is null or mn.author = new.author then return new; end if;
  -- only the first reply on the note (the next ones are seen in the thread itself)
  if exists (select 1 from margin_note_replies r where r.note_id = new.note_id and r.id <> new.id) then return new; end if;
  select p.id, p.space_id, p.thread_id into po from posts p where p.id = mn.post_id;
  if po.id is null then return new; end if;
  select name into who from profiles where id = new.author;
  if po.thread_id is not null then select title into th_title from threads where id = po.thread_id; end if;
  perform public.note_send(mn.author, 'reply',
    coalesce(who, 'מישהו') || ' הגיב על ההערה שלך בשוליים' || case when th_title is not null then ' בדיון "' || public.note_plain(th_title, 80) || '"' else '' end
      || ': «' || public.note_plain(new.text, 60) || '»',
    jsonb_build_object('s', po.space_id, 't', po.thread_id, 'p', po.id));
  return new;
end $$;
revoke execute on function public.notes_on_margin_reply() from public, anon, authenticated;
drop trigger if exists notes_on_margin_reply on public.margin_note_replies;
create trigger notes_on_margin_reply after insert on public.margin_note_replies for each row execute function public.notes_on_margin_reply();

-- live: a reply comes to the open page by itself, like the notes and the marks
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'margin_note_replies') then
    alter publication supabase_realtime add table public.margin_note_replies;
  end if;
end $$;

select 'עדכון 231 הותקן' as status;
