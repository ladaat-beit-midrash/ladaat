-- ביטול update-262: מסיר רק את השורות המשוערות, מחזיר את admin_member_activity של 247 ומוריד את העמודה.
delete from public.member_days where estimated;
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
alter table public.member_days drop column if exists estimated;
select 'עדכון 262 בוטל' as status;
