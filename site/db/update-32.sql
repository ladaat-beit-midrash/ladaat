-- ============================================================================
-- לדעת · update 32: the numbers of "בית המדרש במבט" count every space, the management's network map works,
--                   and the bug helper stops reporting its own running job as a failure
--   1. glance_stats(): for each period (week, month, all) the per-member counts of likes, posts, answers, tags and
--      the longest daily streak, over ALL spaces (private forums and chats included), plus four totals. It returns
--      numbers and member ids only: never a text, a title or the name of a space. A member who asked to stay out of
--      the rankings (profiles.no_rank) is not counted. The site still draws "הדיון החם", "חידוש השבוע" and the
--      network map from the open discussions only, because those show content.
--   2. network_structure(): for the management only. Which members share private spaces, who replies to or tags whom
--      anywhere, and each member's messages (last 30 days), last message, spaces and daily activity. Numbers and ids only.
--      The management cannot read other people's private spaces, so the map could not be drawn from the site's own data.
--   3. bug_scan(): a cron job that is still "running" (the scan itself, at 03:15) was recorded as a failed job each
--      morning. Only runs that really failed (status = 'failed') count now; the false entry is removed.
-- Needs update 28 (profiles.no_rank) and update 30 (bug_marks, bug_scan).
-- Undo: update-32-revert.sql
-- ============================================================================

-- 1 ------------------------------------------------------------------------
create or replace function public.glance_stats() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare out jsonb := '{}'::jsonb; per text; since timestamptz; r jsonb;
begin
  if not public.is_member() then raise exception 'רק חברי בית המדרש'; end if;
  foreach per in array array['week', 'month', 'all'] loop
    since := case per when 'week' then now() - interval '7 days' when 'month' then now() - interval '30 days' else '-infinity'::timestamptz end;
    with lp as (
      select p.id, p.author, p.reply_to, p.mentions, p.created_at, p.thread_id
      from posts p
      join spaces s on s.id = p.space_id and s.deleted_at is null
      join profiles pr on pr.id = p.author and not pr.no_rank
      left join threads t on t.id = p.thread_id
      where not p.deleted and p.hidden_at is null and not p.by_ai and p.author is not null
        and (p.thread_id is null or t.deleted_at is null)
        and p.created_at >= since
    ),
    days as (select distinct author, (created_at at time zone 'Asia/Jerusalem')::date as d from lp),
    runs as (select author, d, d - (row_number() over (partition by author order by d))::int as grp from days),
    best as (select author, max(n) as n from (select author, count(*) as n from runs group by author, grp) q group by author),
    likes as (
      select lp.author, count(*) as n from reactions rx join lp on lp.id = rx.post_id
      where rx.member_id <> lp.author group by lp.author
    ),
    answers as (
      select c.author, count(*) as n from lp c join posts par on par.id = c.reply_to
      where par.author is not null and par.author <> c.author group by c.author
    ),
    tagged as (
      select u.m as member, count(*) as n from lp cross join lateral unnest(lp.mentions) as u(m)
      join profiles pm on pm.id = u.m and not pm.no_rank
      where u.m <> lp.author group by u.m
    )
    select jsonb_build_object(
      'posts',   coalesce((select jsonb_object_agg(author::text, n) from (select author, count(*) as n from lp group by author) x), '{}'::jsonb),
      'likes',   coalesce((select jsonb_object_agg(author::text, n) from likes), '{}'::jsonb),
      'answers', coalesce((select jsonb_object_agg(author::text, n) from answers), '{}'::jsonb),
      'tagged',  coalesce((select jsonb_object_agg(member::text, n) from tagged), '{}'::jsonb),
      'streak',  coalesce((select jsonb_object_agg(author::text, n) from best), '{}'::jsonb),
      'totals',  jsonb_build_object(
        'posts',   (select count(*) from lp),
        'writers', (select count(distinct author) from lp),
        'marks',   (select coalesce(sum(n), 0) from likes),
        'threads', (select count(*) from threads t join spaces s on s.id = t.space_id and s.deleted_at is null
                    where t.deleted_at is null and t.created_at >= since))
    ) into r;
    out := out || jsonb_build_object(per, r);
  end loop;
  return out;
end $$;
revoke all on function public.glance_stats() from public, anon;
grant execute on function public.glance_stats() to authenticated;

-- 2 ------------------------------------------------------------------------
create or replace function public.network_structure() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not public.is_admin() then raise exception 'רק הנהלת בית המדרש'; end if;
  with sp as (select id, fixed from spaces where deleted_at is null and not is_public),
  pm as (
    select m.space_id, m.member_id from space_members m join sp on sp.id = m.space_id
    union
    select sp.id, p.id from sp join profiles p on sp.fixed and p.is_inner
  ),
  lp as (
    select p.id, p.author, p.reply_to, p.mentions, p.created_at
    from posts p join spaces s on s.id = p.space_id and s.deleted_at is null
    left join threads t on t.id = p.thread_id
    where not p.deleted and p.hidden_at is null and p.author is not null and not p.by_ai and (p.thread_id is null or t.deleted_at is null)
  ),
  per as (
    select author, count(*) filter (where created_at >= now() - interval '30 days') as msgs, max(created_at) as last_at from lp group by author
  ),
  spn as (select member_id, count(*) as n from pm group by member_id),
  ties as (
    select a.member_id as x, count(distinct b.member_id) as n from pm a join pm b on a.space_id = b.space_id and a.member_id <> b.member_id group by a.member_id
  ),
  daily as (
    select author, (29 - ((now() at time zone 'Asia/Jerusalem')::date - (created_at at time zone 'Asia/Jerusalem')::date))::int as i, count(*) as c
    from lp where (now() at time zone 'Asia/Jerusalem')::date - (created_at at time zone 'Asia/Jerusalem')::date between 0 and 29 group by 1, 2
  ),
  e_sp as (
    select a.member_id as a, b.member_id as b, count(*) as n from pm a join pm b on a.space_id = b.space_id and a.member_id < b.member_id group by 1, 2
  ),
  talk_raw as (
    select c.author as a, par.author as b from lp c join posts par on par.id = c.reply_to where par.author is not null
    union all
    select c.author, u.m from lp c, unnest(c.mentions) as u(m)
  ),
  e_talk as (
    select case when a < b then a else b end as a, case when a < b then b else a end as b, count(*) as n
    from talk_raw where a <> b group by 1, 2
  )
  select jsonb_build_object(
    'msgs30', (select coalesce(sum(msgs), 0) from per),
    'private', (select count(*) from sp),
    'members', coalesce((select jsonb_object_agg(pr.id::text, jsonb_build_object(
        'msgs', coalesce(per.msgs, 0),
        'last', coalesce(extract(epoch from per.last_at) * 1000, 0)::bigint,
        'spaces', coalesce(spn.n, 0),
        'ties', coalesce(ties.n, 0),
        'daily', (select jsonb_agg(coalesce(d.c, 0) order by g.i) from generate_series(0, 29) as g(i) left join daily d on d.author = pr.id and d.i = g.i)))
      from profiles pr left join per on per.author = pr.id left join spn on spn.member_id = pr.id left join ties on ties.x = pr.id), '{}'::jsonb),
    'edges_spaces', coalesce((select jsonb_agg(jsonb_build_array(a, b, n)) from e_sp), '[]'::jsonb),
    'edges_talk', coalesce((select jsonb_agg(jsonb_build_array(a, b, n)) from e_talk), '[]'::jsonb)
  ) into r;
  return r;
end $$;
revoke all on function public.network_structure() from public, anon;
grant execute on function public.network_structure() to authenticated;

-- 3 ------------------------------------------------------------------------
create or replace function public.bug_scan() returns int
language plpgsql security definer set search_path = public as $$
declare k int;
begin
  with g as (
    select public.bug_signature(message) as sig, 'browser' as source, count(*)::int as n, count(distinct member_id)::int as members,
      min(created_at) as first_seen, max(created_at) as last_seen,
      (array_agg(message order by created_at desc))[1] as sample, (array_agg(place order by created_at desc))[1] as place
    from client_errors group by 1
    union all
    select public.bug_signature('cron · ' || coalesce(j.jobname, d.jobid::text) || ' · ' || coalesce(d.return_message, '')), 'cron', count(*)::int, 0,
      min(d.start_time), max(d.start_time), (array_agg(d.return_message order by d.start_time desc))[1], coalesce(j.jobname, '')
    from cron.job_run_details d left join cron.job j on j.jobid = d.jobid
    -- only a run that really failed: the scan itself is "running" while it looks, and was counted as a failure every morning
    where d.status = 'failed' and d.start_time > now() - interval '7 days'
    group by 1, j.jobname, d.jobid
  )
  insert into bug_marks as b (signature, source, sample, place, n, members, first_seen, last_seen, status, checked_at)
    select sig, source, left(coalesce(sample, ''), 500), left(coalesce(place, ''), 200), n, members, first_seen, last_seen, 'new', now() from g
  on conflict (signature) do update set
    sample = excluded.sample, place = excluded.place, n = excluded.n, members = excluded.members, last_seen = excluded.last_seen, checked_at = now(),
    status = case when b.status = 'resolved' and excluded.last_seen > coalesce(b.resolved_at, b.last_seen) then 'recurring'
                  when b.status = 'new' and b.checked_at is not null then 'open' else b.status end;
  get diagnostics k = row_count;
  return k;
end $$;
revoke all on function public.bug_scan() from public, anon, authenticated;

-- the false entries the scan wrote about itself
delete from public.bug_marks where source = 'cron' and place = 'ladaat-bug-scan';

select 'update 32 installed' as status;
