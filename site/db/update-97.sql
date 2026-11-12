-- לדעת · update 97: סוגי כתיבה, "מאחורי החידוש", שאלת השבוע, ספר בהמשכים, קולות החודש וטיוטה משותפת (12.11.2026)
--  1. threads.flavors: סוגי כתיבה חדשים לצד הקיימים: הגיג (musing), שיר (poem), שאלה פתוחה (openq), סיפור (story),
--     גילוי לב (heart), חידוש (chiddush).
--  2. threads.behind: שורה אופציונלית "איך הרעיון נולד אצלי" (עד 600 תווים), מוצגת מקופלת בשרשור.
--  3. threads.weekq_at: חבר מציג שאלה פתוחה שלו כ"שאלת השבוע". היא מוצגת בראש דף הבית שבוע מרגע הפרסום. לא חובה בכל שבוע.
--  4. threads.serial: פרק ב"ספר בהמשכים" ({book, n}). התכונה מאחורי מתג בניהול (כבוי).
--  5. month_voices(from, to): קולות החודש. עד 6 הודעות של חברים שונים מהדיונים הפתוחים, אלה שקיבלו הכי הרבה סימונים,
--     לכרטיס "מה למדנו החודש". בלי AI. לחברים בלבד, ורק מה שכל חבר יכול לקרוא.
--  6. shared_drafts ו-shared_draft_notes: טיוטה שחבר משתף עם חבר אחד או שניים, כדי לחשוב יחד לפני הפרסום. רק הכותב והשותפים
--     רואים אותה, רק הכותב משנה ומוחק, והשותפים מוסיפים הערות. שותף חדש מקבל התראה.
-- אפשר להריץ פעמיים. ביטול: update-97-revert.sql

-- 1 --------------------------------------------------------------------------------------------------------
alter table public.threads drop constraint if exists threads_flavors_ok;
alter table public.threads add constraint threads_flavors_ok
  check (flavors <@ array['question', 'idea', 'article', 'open', 'musing', 'poem', 'openq', 'story', 'heart', 'chiddush']);
alter table public.threads drop constraint if exists threads_flavor_check;
alter table public.threads add constraint threads_flavor_check
  check (flavor is null or flavor in ('question', 'idea', 'article', 'open', 'musing', 'poem', 'openq', 'story', 'heart', 'chiddush'));

-- 2, 3, 4 --------------------------------------------------------------------------------------------------
alter table public.threads add column if not exists behind text check (behind is null or char_length(behind) <= 600);
alter table public.threads add column if not exists weekq_at timestamptz;
alter table public.threads add column if not exists serial jsonb;
create index if not exists threads_weekq on public.threads (weekq_at) where weekq_at is not null;

-- 5 --------------------------------------------------------------------------------------------------------
create or replace function public.month_voices(p_from timestamptz, p_to timestamptz) returns table (
  post_id uuid, thread_id uuid, title text, author uuid, name text, text text, marks int)
language sql stable security definer set search_path = public as $$
  with cand as (
    select po.id, po.thread_id, t.title, po.author, pr.name, left(po.text, 700) as text,
           (select count(*) from reactions r where r.post_id = po.id and r.member_id <> po.author)::int as marks, po.created_at
      from posts po
      join threads t on t.id = po.thread_id
      join spaces sp on sp.id = po.space_id
      join profiles pr on pr.id = po.author
     where public.is_member()
       and po.created_at >= p_from and po.created_at < p_to and p_to - p_from <= interval '40 days'
       and not po.deleted and po.hidden_at is null and not po.by_ai and t.deleted_at is null
       and sp.is_public and not sp.fixed and not sp.married_only and sp.deleted_at is null
       and public.thread_open_to(t.id, auth.uid())
       and char_length(po.text) >= 40
       and not coalesce(pr.no_rank, false) and pr.removed_at is null
       and pr.id <> '50d832e4-4cbe-47dd-9482-544e40d8c7e4'
  ), best as (
    select distinct on (author) * from cand order by author, marks desc, created_at desc
  )
  select id, thread_id, title, author, name, text, marks from best where marks > 0 order by marks desc, created_at desc limit 6;
$$;
revoke all on function public.month_voices(timestamptz, timestamptz) from public, anon;
grant execute on function public.month_voices(timestamptz, timestamptz) to authenticated;

-- 6 --------------------------------------------------------------------------------------------------------
create table if not exists public.shared_drafts (
  id          uuid primary key default gen_random_uuid(),
  owner       uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title       text not null default '' check (char_length(title) <= 200),
  body        text not null default '' check (char_length(body) <= 20000),
  share_with  uuid[] not null default '{}' check (cardinality(share_with) between 1 and 2),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create table if not exists public.shared_draft_notes (
  id          uuid primary key default gen_random_uuid(),
  draft_id    uuid not null references public.shared_drafts(id) on delete cascade,
  author      uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  text        text not null check (char_length(btrim(text)) between 1 and 2000),
  created_at  timestamptz not null default now()
);
create index if not exists shared_draft_notes_draft on public.shared_draft_notes (draft_id, created_at);

create or replace function public.draft_member(d uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_member() and exists (select 1 from shared_drafts x where x.id = d and (x.owner = auth.uid() or auth.uid() = any(x.share_with)));
$$;
revoke all on function public.draft_member(uuid) from public, anon;
grant execute on function public.draft_member(uuid) to authenticated;

alter table public.shared_drafts enable row level security;
alter table public.shared_draft_notes enable row level security;
revoke all on public.shared_drafts, public.shared_draft_notes from anon, public;
grant select, insert, update, delete on public.shared_drafts, public.shared_draft_notes to authenticated;

drop policy if exists "see a shared draft" on public.shared_drafts;
create policy "see a shared draft" on public.shared_drafts for select to authenticated
  using (public.is_member() and (owner = auth.uid() or auth.uid() = any(share_with)));
drop policy if exists "share a draft" on public.shared_drafts;
create policy "share a draft" on public.shared_drafts for insert to authenticated
  with check (public.is_member() and owner = auth.uid() and not (auth.uid() = any(share_with)));
drop policy if exists "change own shared draft" on public.shared_drafts;
create policy "change own shared draft" on public.shared_drafts for update to authenticated
  using (owner = auth.uid()) with check (owner = auth.uid() and not (auth.uid() = any(share_with)));
drop policy if exists "remove own shared draft" on public.shared_drafts;
create policy "remove own shared draft" on public.shared_drafts for delete to authenticated using (owner = auth.uid());

drop policy if exists "see draft notes" on public.shared_draft_notes;
create policy "see draft notes" on public.shared_draft_notes for select to authenticated using (public.draft_member(draft_id));
drop policy if exists "write a draft note" on public.shared_draft_notes;
create policy "write a draft note" on public.shared_draft_notes for insert to authenticated
  with check (author = auth.uid() and public.draft_member(draft_id));
drop policy if exists "remove own draft note" on public.shared_draft_notes;
create policy "remove own draft note" on public.shared_draft_notes for delete to authenticated using (author = auth.uid());

-- the dates are the database's; only real members may be partners; a new partner gets a notice, and so does the other side of a new note
create or replace function public.shared_drafts_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare who text; added uuid[];
begin
  if exists (select 1 from unnest(new.share_with) m where not exists (select 1 from profiles p where p.id = m and p.removed_at is null)) then
    raise exception 'not a member' using errcode = '22023';
  end if;
  if tg_op = 'INSERT' then
    if (select count(*) from shared_drafts where owner = new.owner) >= 20 then raise exception 'too many drafts' using errcode = '22023'; end if;
    new.created_at := now(); added := new.share_with;
  else
    new.owner := old.owner; new.created_at := old.created_at;
    added := array(select unnest(new.share_with) except select unnest(old.share_with));
  end if;
  new.updated_at := now();
  select coalesce(name, 'חבר') into who from profiles where id = new.owner;
  insert into notifications (to_member, kind, text, target)
    select m, 'draft', who || ' שיתף איתך טיוטה לחשוב עליה יחד' || case when new.title <> '' then ': "' || left(new.title, 80) || '"' else '' end, jsonb_build_object('sd', new.id)
      from unnest(added) m;
  return new;
end $$;
revoke all on function public.shared_drafts_guard() from public, anon, authenticated;
drop trigger if exists shared_drafts_guard on public.shared_drafts;
create trigger shared_drafts_guard before insert or update on public.shared_drafts
  for each row execute function public.shared_drafts_guard();

create or replace function public.shared_draft_notes_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare d shared_drafts; who text;
begin
  new.created_at := now(); new.text := btrim(new.text);
  select * into d from shared_drafts where id = new.draft_id;
  select coalesce(name, 'חבר') into who from profiles where id = new.author;
  insert into notifications (to_member, kind, text, target)
    select m, 'draft', who || ' כתב הערה על הטיוטה' || case when d.title <> '' then ' "' || left(d.title, 80) || '"' else '' end, jsonb_build_object('sd', d.id)
      from unnest(array_append(d.share_with, d.owner)) m where m <> new.author;
  return new;
end $$;
revoke all on function public.shared_draft_notes_guard() from public, anon, authenticated;
drop trigger if exists shared_draft_notes_guard on public.shared_draft_notes;
create trigger shared_draft_notes_guard before insert on public.shared_draft_notes
  for each row execute function public.shared_draft_notes_guard();

select 'עדכון 97 הותקן' as status;
