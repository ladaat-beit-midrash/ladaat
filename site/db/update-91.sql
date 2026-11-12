-- לדעת · update 91: מסלולי לימוד קבוצתיים, וחידוש השבוע במייל השבועי (12.11.2026)
--  1. study_tracks: חבורה (קבוצה או פורום פרטי) בוחרת מסכת או ספר וקצב. שורה אחת לכל מסלול: עד היכן הגיעה החבורה יחד
--     (done_unit, פס ההתקדמות המשותף), ותור מוסרי השיעור (turns, ומי הבא בתור: turn_at). רק מי שרואה את המרחב רואה,
--     פותח ומעדכן את המסלול (can_see_space, שכבר בודקת שהוא חבר). מוחק רק מי שפתח, או ההנהלה.
--     באתר התכונה מאחורי המתג TRACKS בקוד (כבוי), ולכן הטבלה ריקה עד שידליקו אותו.
--  2. week_chiddush(): ההודעה שנכתבה בשבוע האחרון וקיבלה הכי הרבה סימוני "חידוש" (💡), כמו בדף "בית המדרש במבט", מהדיונים הפתוחים בלבד
--     (מרחב פתוח, לא לנשואים, בלי תגיות סגורות), בלי חשבון הבדיקה ובלי מי שביקש לא להופיע בדירוגים. לשרת בלבד (פונקציית המייל).
-- אפשר להריץ פעמיים. ביטול: update-91-revert.sql

-- 1 --------------------------------------------------------------------------------------------------------
create table if not exists public.study_tracks (
  id          uuid primary key default gen_random_uuid(),
  space_id    uuid not null references public.spaces(id) on delete cascade,
  book        text not null check (char_length(btrim(book)) between 1 and 80),
  kind        text not null default 'bavli' check (kind in ('bavli', 'book')),
  first_unit  int  not null default 2 check (first_unit between 0 and 5000),
  last_unit   int  not null check (last_unit between 0 and 5000),
  unit_word   text not null default 'דף' check (char_length(unit_word) between 1 and 20),
  pace        numeric not null default 1 check (pace > 0 and pace <= 50),   -- units a day
  started_on  date not null default current_date,
  done_unit   int check (done_unit is null or done_unit between 0 and 5000),
  turns       uuid[] not null default '{}' check (cardinality(turns) <= 60),
  turn_at     int  not null default 0 check (turn_at >= 0),
  last_by     uuid references public.profiles(id) on delete set null,
  last_at     timestamptz,
  created_by  uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  updated_by  uuid references public.profiles(id) on delete set null,
  updated_at  timestamptz not null default now(),
  check (last_unit >= first_unit)
);
create index if not exists study_tracks_space on public.study_tracks (space_id);

alter table public.study_tracks enable row level security;
revoke all on public.study_tracks from anon, public;
grant select, insert, update, delete on public.study_tracks to authenticated;

drop policy if exists "see tracks" on public.study_tracks;
create policy "see tracks" on public.study_tracks for select to authenticated using (public.can_see_space(space_id));
drop policy if exists "open a track" on public.study_tracks;
create policy "open a track" on public.study_tracks for insert to authenticated
  with check (created_by = auth.uid() and public.can_see_space(space_id));
drop policy if exists "move a track" on public.study_tracks;
create policy "move a track" on public.study_tracks for update to authenticated
  using (public.can_see_space(space_id)) with check (public.can_see_space(space_id));
drop policy if exists "remove a track" on public.study_tracks;
create policy "remove a track" on public.study_tracks for delete to authenticated
  using (public.can_see_space(space_id) and (created_by = auth.uid() or public.is_admin()));

-- the place, the opener and the dates are kept by the database; ten tracks at most in one place
create or replace function public.study_tracks_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if (select count(*) from study_tracks where space_id = new.space_id) >= 10 then
      raise exception 'too many tracks' using errcode = '22023';
    end if;
    new.created_at := now(); new.started_on := coalesce(new.started_on, current_date);
  else
    new.space_id := old.space_id; new.created_by := old.created_by; new.created_at := old.created_at;
  end if;
  new.updated_at := now(); new.updated_by := auth.uid();
  if new.turn_at >= greatest(cardinality(new.turns), 1) then new.turn_at := 0; end if;
  return new;
end $$;
revoke all on function public.study_tracks_guard() from public, anon, authenticated;
drop trigger if exists study_tracks_guard on public.study_tracks;
create trigger study_tracks_guard before insert or update on public.study_tracks
  for each row execute function public.study_tracks_guard();

-- 2 --------------------------------------------------------------------------------------------------------
create or replace function public.week_chiddush() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('t', t.id, 'title', t.title, 'p', po.id, 'text', left(po.text, 600),
                            'author', coalesce(pr.name, ''), 'n', x.n)
    from (select r.post_id, count(*) as n
            from reactions r join posts po on po.id = r.post_id
           where r.emoji = '💡' and po.created_at > now() - interval '7 days' and r.member_id is distinct from po.author
           group by r.post_id) x
    join posts po on po.id = x.post_id
    join threads t on t.id = po.thread_id
    join spaces sp on sp.id = po.space_id
    join profiles pr on pr.id = po.author
   where not po.deleted and po.hidden_at is null and not po.by_ai and t.deleted_at is null
     and sp.is_public and not sp.fixed and not sp.married_only and sp.deleted_at is null
     and public.thread_open_to(t.id, null)
     and not coalesce(pr.no_rank, false) and pr.removed_at is null
     and pr.id <> '50d832e4-4cbe-47dd-9482-544e40d8c7e4'
   order by x.n desc, po.created_at desc
   limit 1;
$$;
revoke all on function public.week_chiddush() from public, anon, authenticated;
grant execute on function public.week_chiddush() to service_role;

select 'עדכון 91 הותקן' as status;
