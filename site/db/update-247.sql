-- update-247 (המנהל, 26.11.2026): גרף הנוכחות מדויק גם לגבי קריאה (משה: ״ואת 2״).
-- public.reads שומרת לכל דיון רק את הפתיחה האחרונה, ולכן קריאה של ימים קודמים נמחקה מהספירה. מעכשיו כל פתיחה נספרת גם ב-member_days:
-- חבר, יום (שעון ישראל), וכמה פתיחות היו בו. רק מספר, בלי מה נפתח. אף חבר לא קורא את הטבלה; רק admin_member_activity (מנהלים בלבד).
-- admin_member_activity: לימים מאז שהספירה החדשה התחילה, הקריאה באה מ-member_days; לימים שלפני, כמו קודם, מ-reads.
-- בטוח להריץ שוב. ביטול: update-247-revert.sql.
create table if not exists public.member_days (
  member_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  n int not null default 0,
  primary key (member_id, day)
);
alter table public.member_days enable row level security;
revoke all on public.member_days from anon, authenticated;

create or replace function public.member_days_count() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.member_id is null or new.read_at is null then return new; end if;
  if tg_op = 'UPDATE' and old.read_at is not distinct from new.read_at then return new; end if;
  insert into member_days (member_id, day, n) values (new.member_id, (new.read_at at time zone 'Asia/Jerusalem')::date, 1)
    on conflict (member_id, day) do update set n = member_days.n + 1;
  return new;
exception when others then return new;   -- the count never stops a read mark
end $$;
drop trigger if exists member_days_count on public.reads;
create trigger member_days_count after insert or update of read_at on public.reads for each row execute function public.member_days_count();

create or replace function public.admin_member_activity(p_days int default 30) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d int := greatest(7, least(coalesce(p_days, 30), 90)); since date; out jsonb;
begin
  if not exists (select 1 from profiles where id = auth.uid() and is_admin and removed_at is null) then
    raise exception 'הנהלת בית המדרש בלבד' using errcode = '42501';
  end if;
  since := coalesce((select min(day) from member_days), 'infinity'::date);
  with act as (
    select member_id m, (read_at at time zone 'Asia/Jerusalem')::date dd, 1 n, read_at t from reads
     where read_at > now() - make_interval(days => d + 1) and (read_at at time zone 'Asia/Jerusalem')::date < since
    union all select member_id, day, n, (day + time '12:00') at time zone 'Asia/Jerusalem' from member_days where day >= (now() at time zone 'Asia/Jerusalem')::date - d
    union all select author, (created_at at time zone 'Asia/Jerusalem')::date, 1, created_at from posts where author is not null and created_at > now() - make_interval(days => d + 1)
    union all select member_id, (created_at at time zone 'Asia/Jerusalem')::date, 1, created_at from reactions where created_at > now() - make_interval(days => d + 1)),
  byday as (select m, dd, sum(n)::int n from act group by 1, 2),
  lastseen as (
    select m, max(t) t from (
      select member_id m, read_at t from reads union all select author, created_at from posts where author is not null
      union all select member_id, created_at from reactions) x group by m),
  mem as (
    select p.id, p.name, p.joined_at from profiles p
     where p.removed_at is null and p.id <> '50d832e4-4cbe-47dd-9482-544e40d8c7e4'
       and coalesce(p.email, '') not like '%.invalid' and coalesce(p.email, '') not like '%@ladaat-demo.example')
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', mem.id, 'name', mem.name, 'joined', mem.joined_at,
           'last', (select t from lastseen where lastseen.m = mem.id),
           'days', coalesce((select jsonb_object_agg(dd, n) from byday where byday.m = mem.id), '{}'::jsonb),
           'posts', (select count(*) from posts where posts.author = mem.id and not coalesce(posts.deleted, false)))
         order by (select t from lastseen where lastseen.m = mem.id) desc nulls last), '[]'::jsonb)
    into out from mem;
  return out;
end $$;
revoke all on function public.admin_member_activity(int) from public, anon;
grant execute on function public.admin_member_activity(int) to authenticated;
select 'עדכון 247 הותקן: כל פתיחה נספרת לפי יום, לגרף הנוכחות' as status;
