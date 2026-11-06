-- לדעת · update 50: the numbers of ״בית המדרש במבט״ count only the open discussions (what every member can read)
-- Before: glance_stats() counted every space, private forums and chats too, so once the page opens to all members a member would see how much another wrote in private.
-- After: only public, non-inner spaces. Undo: update-50-revert.sql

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
      join spaces s on s.id = p.space_id and s.deleted_at is null and s.is_public and not s.fixed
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
        'threads', (select count(*) from threads t join spaces s on s.id = t.space_id and s.deleted_at is null and s.is_public and not s.fixed
                    where t.deleted_at is null and t.created_at >= since))
    ) into r;
    out := out || jsonb_build_object(per, r);
  end loop;
  return out;
end $$;
revoke all on function public.glance_stats() from public, anon;
grant execute on function public.glance_stats() to authenticated;

select 'update 50 installed' as status;
