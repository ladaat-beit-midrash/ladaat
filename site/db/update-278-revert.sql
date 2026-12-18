-- update-278-revert: מחזיר את my_recent, private.glance_compute ו-search_posts בדיוק כמו שרצו בחי ב-18.12.2026, לפני update-278 (my_recent של update-258, glance_compute של update-186, search_posts של update-195). הביטויים נלקחו מהמסד החי בקריאה בלבד.
begin;

CREATE OR REPLACE FUNCTION public.my_recent()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
end $function$;

CREATE OR REPLACE FUNCTION private.glance_compute()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare out jsonb := '{}'::jsonb; per text; since timestamptz; r jsonb;
begin
  if not public.is_member() then raise exception 'רק חברי בית המדרש'; end if;
  foreach per in array array['week', 'month', 'all'] loop
    since := case per when 'week' then now() - interval '7 days' when 'month' then now() - interval '30 days' else '-infinity'::timestamptz end;
    with lp as (
      select p.id, p.author, p.reply_to, p.mentions, p.created_at, p.thread_id
      from posts p
      join spaces s on s.id = p.space_id and s.deleted_at is null and s.is_public and not s.fixed and not s.married_only
      join profiles pr on pr.id = p.author and not pr.no_rank
      left join threads t on t.id = p.thread_id
      where not p.deleted and p.hidden_at is null and not p.by_ai and p.author is not null
        and (p.thread_id is null or (t.deleted_at is null and not public.tags_married(t.tags) and not private.tags_restricted(t.tags)))
        and p.created_at >= since
    ),
    days as (select distinct author, (created_at at time zone 'Asia/Jerusalem')::date as d from lp),
    runs as (select author, d, d - (row_number() over (partition by author order by d))::int as grp from days),
    best as (select author, max(n) as n from (select author, count(*) as n from runs group by author, grp) q group by author),
    likes as (
      select lp.author, count(*) as n from reactions rx join lp on lp.id = rx.post_id
      where rx.member_id <> lp.author group by lp.author
    ),
    given as (
      select rx.member_id as author, count(*) as n from reactions rx join lp on lp.id = rx.post_id
      join profiles gp on gp.id = rx.member_id and not gp.no_rank
      where rx.member_id <> lp.author group by rx.member_id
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
      'given',   coalesce((select jsonb_object_agg(author::text, n) from given), '{}'::jsonb),
      'answers', coalesce((select jsonb_object_agg(author::text, n) from answers), '{}'::jsonb),
      'tagged',  coalesce((select jsonb_object_agg(member::text, n) from tagged), '{}'::jsonb),
      'streak',  coalesce((select jsonb_object_agg(author::text, n) from best), '{}'::jsonb),
      'totals',  jsonb_build_object(
        'posts',   (select count(*) from lp),
        'writers', (select count(distinct author) from lp),
        'marks',   (select coalesce(sum(n), 0) from likes),
        'threads', (select count(*) from threads t join spaces s on s.id = t.space_id and s.deleted_at is null and s.is_public and not s.fixed and not s.married_only
                    where t.deleted_at is null and not s.married_only and not public.tags_married(t.tags) and not private.tags_restricted(t.tags) and t.created_at >= since))
    ) into r;
    out := out || jsonb_build_object(per, r);
  end loop;
  return out;
end $function$;

CREATE OR REPLACE FUNCTION public.search_posts(q text, before timestamp with time zone DEFAULT NULL::timestamp with time zone, lim integer DEFAULT 50)
 RETURNS SETOF posts
 LANGUAGE sql
 STABLE
AS $function$
  with words as (
    select n, w from unnest(regexp_split_to_array(btrim(left(coalesce(q, ''), 200)), '\s+')) with ordinality as x(w, n) where length(w) >= 2 and n <= 8
  ),
  -- each word as written, and the same word with one, two or three joining letters taken off its front
  forms as (
    select n, w f from words
    union
    select n, substr(w, k + 1) from words, generate_series(1, 3) k
    where length(w) - k >= 3 and substr(w, 1, k) ~ '^[והבכלמש]+$'
  ),
  safe as (select n, replace(replace(replace(f, '\', '\\'), '%', '\%'), '_', '\_') f from forms)
  select p.* from public.posts p
  cross join lateral (
    select coalesce(p.text, '') || case when p.files <> '[]'::jsonb then coalesce((
      select ' ' || string_agg(f.body, ' ') from public.post_file_texts f
      where f.post_id = p.id and p.files @> jsonb_build_array(jsonb_build_object('path', f.path))), '') else '' end as hay
  ) h
  where exists (select 1 from words)
    -- every word of the query, in one of its forms
    and not exists (select 1 from words where not exists (select 1 from safe where safe.n = words.n and h.hay ilike '%' || safe.f || '%'))
    and not coalesce(p.deleted, false)
    and (before is null or p.created_at < before)
  order by p.created_at desc, p.id desc
  limit least(greatest(coalesce(lim, 50), 1), 200)
$function$;

commit;
select 'עדכון 278 בוטל: my_recent, glance_compute ו-search_posts כמו קודם' as status;
