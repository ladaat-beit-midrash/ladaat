-- update-258 (Moshe 27.11.2026): "במה עסקת לאחרונה" on "בית המדרש במבט". A short summary of the caller's own last two weeks:
-- the discussions he wrote in (with how many messages) and the ones he read, and what he wrote about most (a tag, or the forum).
--   my_recent()   no member parameter: only the rows of auth.uid(). Nobody can ask for another member.
-- privacy: every discussion passes can_see_space (membership, married-only, deleted), member_sees_space and thread_open_to for the
--   caller himself, so a place or a discussion that was closed to him since does not appear. Not a ranking: noRank changes nothing,
--   since only he sees it. Checked by privacy-leaks.js, myRecent()
-- married-trace: the caller sees only his own reads and writings, and only where he may still read; nothing reaches another member
-- Revert: update-258-revert.sql
-- privacy-review: אבטחה ופרטיות, 27.11

create or replace function public.my_recent() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); since timestamptz := now() - interval '14 days'; r jsonb;
begin
  if me is null or not public.is_member() then return null; end if;
  with ok as (
    select th.id, th.title, th.tags, th.space_id, sp.name as space from threads th join spaces sp on sp.id = th.space_id
    where th.deleted_at is null and sp.deleted_at is null
      and public.can_see_space(th.space_id) and public.member_sees_space(me, th.space_id) and public.thread_open_to(th.id, me)
  ), w as (
    select po.thread_id as id, count(*) as n, max(po.created_at) as last from posts po
    where po.author = me and po.thread_id is not null and po.created_at >= since and not po.deleted and po.hidden_at is null
    group by po.thread_id
  ), wrote as (
    select ok.*, w.n, w.last from w join ok on ok.id = w.id
  ), rd as (
    select substr(re.key, 3)::uuid as id, re.read_at from reads re
    where re.member_id = me and re.read_at >= since
      and re.key ~ '^t:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  ), red as (
    select ok.*, rd.read_at from rd join ok on ok.id = rd.id where not exists (select 1 from wrote x where x.id = ok.id)
  )
  select jsonb_build_object(
    -- "עסקת בעיקר ב…": the tag he wrote under most (not the plain ones), else the forum he wrote in most, unless it is the general one
    'main', coalesce((select g from wrote x, unnest(x.tags) g where g not in ('כללי', 'לנשואים') group by g order by sum(x.n) desc, max(x.last) desc limit 1),
      (select x.space from wrote x where x.space <> 'בית המדרש' group by x.space_id, x.space order by sum(x.n) desc, max(x.last) desc limit 1)),
    'wrote', coalesce((select jsonb_agg(jsonb_build_object('t', x.id, 's', x.space_id, 'title', x.title, 'n', x.n) order by x.n desc, x.last desc)
      from (select * from wrote order by n desc, last desc limit 2) x), '[]'),
    'read', coalesce((select jsonb_agg(jsonb_build_object('t', x.id, 's', x.space_id, 'title', x.title) order by x.read_at desc)
      from (select * from red order by read_at desc limit 2) x), '[]')) into r;
  return r;
end $$;
revoke all on function public.my_recent() from public, anon;
grant execute on function public.my_recent() to authenticated;
