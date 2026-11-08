-- לדעת · update 64: שלוש רמות לחסימה, ו"מועדפים".
-- 1. member_blocks.level: quiet (בלי התראות ומיילים, התוכן נראה), hide (הודעות מכווצות, ברירת המחדל), full (גם דיונים שפתח מוסתרים מהרשימות).
--    ההתראות מהחבר החסום נחסמות בכל הרמות (update 63). החבר החסום אינו יודע.
-- 2. member_favorites: טבלה פרטית (רק השורות של החבר עצמו). מועדפים באים ראשונים ברשימות, ואם notify דלוק החבר מקבל התראה (ומייל, שנבנה מההתראות)
--    כשהמועדף פותח דיון חדש או כותב בדיון שהחבר רואה. צריך את update 63 לפני כן.
-- אפשר להריץ פעמיים. ביטול: update-64-revert.sql
alter table public.member_blocks add column if not exists level text not null default 'hide';
alter table public.member_blocks drop constraint if exists member_blocks_level_check;
alter table public.member_blocks add constraint member_blocks_level_check check (level in ('quiet', 'hide', 'full'));
grant update on public.member_blocks to authenticated;

create table if not exists public.member_favorites (
  member_id   uuid not null references public.profiles(id) on delete cascade,
  favorite_id uuid not null references public.profiles(id) on delete cascade,
  notify      boolean not null default false,
  created_at  timestamptz not null default now(),
  primary key (member_id, favorite_id),
  check (member_id <> favorite_id)
);
alter table public.member_favorites enable row level security;
revoke all on public.member_favorites from anon;
grant select, insert, update, delete on public.member_favorites to authenticated;
drop policy if exists "own favorites" on public.member_favorites;
create policy "own favorites" on public.member_favorites for all to authenticated
  using (member_id = auth.uid()) with check (member_id = auth.uid());

-- התראה על מועדף שפתח דיון חדש או כתב בדיון (רק בדיונים, לא בצ'אט; רק למי שרואה את המרחב; לא למתויג או למי שהשיבו לו, שכבר קיבלו)
create or replace function public.notes_on_favorite() returns trigger
language plpgsql security definer set search_path = public as $$
declare who text; th_title text; sp_name text; first_post boolean; parent uuid; tgt jsonb;
begin
  if auth.uid() is null or new.author is null or new.thread_id is null then return new; end if;
  if not exists (select 1 from public.member_favorites f where f.favorite_id = new.author and f.notify) then return new; end if;
  select name into who from profiles where id = new.author; who := coalesce(who, 'מישהו');
  select title into th_title from threads where id = new.thread_id;
  select name into sp_name from spaces where id = new.space_id;
  first_post := not exists (select 1 from posts p where p.thread_id = new.thread_id and p.id <> new.id);
  if new.reply_to is not null then select author into parent from posts where id = new.reply_to; end if;
  tgt := jsonb_build_object('s', new.space_id, 't', new.thread_id, 'p', new.id);
  perform public.note_send(f.member_id, 'favorite',
    case when first_post then who || ' פתח דיון חדש: "' || coalesce(th_title, '') || '"' else who || ' כתב בדיון: "' || coalesce(th_title, '') || '"' end, tgt)
  from public.member_favorites f
  where f.favorite_id = new.author and f.notify and f.member_id is distinct from parent
    and not (f.member_id = any (coalesce(new.mentions, '{}')))
    and public.member_sees_space(f.member_id, new.space_id);
  return new;
end $$;
drop trigger if exists notes_on_favorite on public.posts;
create trigger notes_on_favorite after insert on public.posts for each row execute function public.notes_on_favorite();

-- הזמנה למרחב פרטי מחבר חסום נחסמת רק ברמות "הסתרת הודעות" ו"הסתרה מלאה"; ברמת "בלי התראות" אפשר לשוחח
create or replace function public.members_skip_blocked() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.spaces s join public.member_blocks b on b.blocker_id = new.member_id and b.blocked_id = s.owner
             where s.id = new.space_id and not s.is_public and b.level <> 'quiet') then
    return null;
  end if;
  return new;
end $$;

select 'עדכון 64 הותקן' as status;
