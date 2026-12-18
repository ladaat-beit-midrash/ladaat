-- update-278 (ביצועים ב, 18.12.2026): ״להאיץ את ״במה עסקת לאחרונה״, את ״בית המדרש במבט״ ואת החיפוש״. אותן תוצאות, ואותה נראות, רק בלי עבודה לכל שורה.
-- (לפי הגרסאות שרצות בחי ב-18.12, נקראו בקריאה בלבד: my_recent של update-258, private.glance_compute של update-186, search_posts של update-195)
-- privacy-review: המנהל, 18.12.2026: search_posts נשארת security invoker; כל קלט החבר עובר quote_literal (גם %, _ וגרש), cap מספר שלם, ו-before דרך quote_literal. my_recent ו-glance_compute משתמשות באותן visible_spaces ו-closed_tags של 185/268, ו-sql-tests הראה תשובות זהות ל-36 חברים.
-- privacy: מה שכל חבר רואה לא משתנה. my_recent בודקת את אותם שלושה תנאים בדיוק (מקום שהחבר רואה, מקום שהוא חבר בו או פתוח לו, ודיון פתוח לתגיות שלו), אבל כקבוצה שמחושבת פעם אחת לשאילתה (private.visible_spaces ו-private.closed_tags, אותן שתי פונקציות שהכללים של posts ו-notifications משתמשים בהן מאז update-185 ו-update-268) ולא בקריאה לכל דיון. glance_compute לא תלויה בחבר (התוצאה משותפת ושמורה): אותו סינון תגיות סגורות, רק מחושב פעם אחת. search_posts נשארת security invoker, כלומר כללי הקריאה של posts ושל post_file_texts חלים על המחפש בדיוק כמו קודם, ואין בה קריאה לתוכן שלא עבר אותם.
-- privacy-test: site/tools/staging/sql-tests.js 278 (שוויון לכל חבר: my_recent, החיפוש ו-glance_compute אותם מזהים לפני ואחרי, והחיפוש של מי שאינו רשאי לא מוצא את התוכן הסגור) ו-privacy-leaks.js (החיפוש והדיונים הסגורים, ללא שינוי בו)
-- בטוח להרצה חוזרת. ביטול: update-278-revert.sql.
begin;

-- 1. my_recent: קבוצת הדיונים הנראים לחבר מחושבת פעם אחת, ורק לדיונים שהחבר כתב בהם או קרא (ולא לכל 1,500 הדיונים)
--    was: can_see_space(th.space_id) and member_sees_space(me, th.space_id) and thread_open_to(th.id, me), לכל דיון
--    now: th.space_id in (select private.visible_spaces()) and not (th.tags && (select private.closed_tags()))
--    (visible_spaces היא בדיוק can_see_space וגם member_sees_space של החבר עצמו; closed_tags היא ההפך של thread_open_to: מנהל 0 סגורות)
create or replace function public.my_recent()
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare me uuid := auth.uid(); since timestamptz := now() - interval '14 days'; r jsonb;
begin
  if me is null or not public.is_member() then return null; end if;
  with w as (
    select po.thread_id as id, count(*) as n, max(po.created_at) as last from posts po
    where po.author = me and po.thread_id is not null and po.created_at >= since and not po.deleted and po.hidden_at is null
    group by po.thread_id
  ), rd as (
    select substr(re.key, 3)::uuid as id, re.read_at from reads re
    where re.member_id = me and re.read_at >= since
      and re.key ~ '^t:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  ), ok as (
    -- only the discussions he wrote in or read; the set of places and closed tags is worked out once, not once per discussion
    select th.id, th.title, th.tags, th.space_id, sp.name as space from threads th join spaces sp on sp.id = th.space_id
    where th.id in (select id from w union select id from rd)
      and th.deleted_at is null and sp.deleted_at is null
      and th.space_id in (select private.visible_spaces())
      and not (coalesce(th.tags, '{}'::text[]) && (select private.closed_tags()))
  ), wrote as (
    select ok.*, w.n, w.last from w join ok on ok.id = w.id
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

-- 2. private.glance_compute (מאחורי glance_stats, שנשמרת 15 דקות): tags_married(t.tags) ו-tags_restricted(t.tags) נקראו לכל הודעה, שלוש פעמים (שבוע, חודש, הכול).
--    התוצאה לא תלויה בחבר, ולכן אותם שני התנאים הם ״אף תגית של הדיון היא של נשואים או סגורה״, והרשימה של התגיות האלה מחושבת פעם אחת
create or replace function private.glance_compute()
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare out jsonb := '{}'::jsonb; per text; since timestamptz; r jsonb;
  shut text[];
begin
  if not public.is_member() then raise exception 'רק חברי בית המדרש'; end if;
  -- the tags of married-only or closed discussions (tags_married or tags_restricted), once
  shut := coalesce(array(select c.name from categories c where c.married_only or c.restricted), '{}'::text[]);
  foreach per in array array['week', 'month', 'all'] loop
    since := case per when 'week' then now() - interval '7 days' when 'month' then now() - interval '30 days' else '-infinity'::timestamptz end;
    with lp as (
      select p.id, p.author, p.reply_to, p.mentions, p.created_at, p.thread_id
      from posts p
      join spaces s on s.id = p.space_id and s.deleted_at is null and s.is_public and not s.fixed and not s.married_only
      join profiles pr on pr.id = p.author and not pr.no_rank
      left join threads t on t.id = p.thread_id
      where not p.deleted and p.hidden_at is null and not p.by_ai and p.author is not null
        and (p.thread_id is null or (t.deleted_at is null and not (coalesce(t.tags, '{}'::text[]) && shut)))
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
                    where t.deleted_at is null and not s.married_only and not (coalesce(t.tags, '{}'::text[]) && shut) and t.created_at >= since))
    ) into r;
    out := out || jsonb_build_object(per, r);
  end loop;
  return out;
end $function$;

-- 3. search_posts: המילים נבדקות ישירות ב-p.text, כשהתבניות כתובות בשאילתה עצמה, ולכן האינדקס posts_text_trgm משמש (קודם הטקסט נבנה בביטוי
--    עם הקבצים המצורפים והתבניות הגיעו משורות, והשאילתה סרקה את ההודעות מהחדשה לישנה). הטקסט של הקבצים המצורפים נבדק בנפרד, והתוצאות מאוחדות:
--    הודעה נכנסת אם כל מילה בה (בטקסט, או בטקסט של קובץ שעדיין בה), בדיוק כמו קודם. הודעה שכל המילים בטקסט שלה: מהחיפוש הישיר.
--    הודעה שמילה אחת לפחות נמצאת רק בקובץ שלה: מצאנו אותה לפי טקסט הקבצים, ובודקים אותה במלואה כמו קודם.
--    הפונקציה security invoker, כמו קודם: כללי הקריאה של posts ושל post_file_texts חלים על המחפש. התבניות נכתבות עם quote_literal, בלי הדבקה של טקסט המחפש.
create or replace function public.search_posts(q text, before timestamptz default null, lim int default 50) returns setof public.posts
language plpgsql stable security invoker as $$
declare
  ws text[] := regexp_split_to_array(btrim(left(coalesce(q, ''), 200)), '\s+');
  i int; k int; w text; f text; forms text[]; pats text[];
  by_text text[] := '{}'; by_hay text[] := '{}'; every text[] := '{}';
  cap int := least(greatest(coalesce(lim, 50), 1), 200);
  until_t text := case when before is null then '' else ' and p.created_at < ' || quote_literal(before::text) || '::timestamptz' end;
begin
  -- the words (at most 8, two letters or more), and for each its forms: as written, and with one, two or three joining letters taken off its front
  for i in 1 .. coalesce(array_length(ws, 1), 0) loop
    w := ws[i];
    continue when i > 8 or length(w) < 2;
    forms := array[w];
    for k in 1 .. 3 loop
      if length(w) - k >= 3 and substr(w, 1, k) ~ '^[והבכלמש]+$' then forms := forms || substr(w, k + 1); end if;
    end loop;
    pats := '{}';
    foreach f in array forms loop
      pats := pats || quote_literal('%' || replace(replace(replace(f, '\', '\\'), '%', '\%'), '_', '\_') || '%');
    end loop;
    -- one clause per word: one of its forms is in the text (or, for the second clause, in the text with the files' texts)
    by_text := by_text || ('(' || array_to_string(array(select 'p.text ilike ' || x from unnest(pats) x), ' or ') || ')');
    by_hay  := by_hay  || ('(' || array_to_string(array(select 'h.hay ilike ' || x from unnest(pats) x), ' or ') || ')');
    every   := every || pats;
  end loop;
  if coalesce(array_length(by_text, 1), 0) = 0 then return; end if;
  return query execute
    'with t as (select p.* from public.posts p where ' || array_to_string(by_text, ' and ')
      || ' and not coalesce(p.deleted, false)' || until_t || ' order by p.created_at desc, p.id desc limit ' || cap || '),'
    || ' f as (select p.* from public.posts p'
      || ' cross join lateral (select coalesce(p.text, '''') || case when p.files <> ''[]''::jsonb then coalesce(('
      || 'select '' '' || string_agg(ft.body, '' '') from public.post_file_texts ft'
      || ' where ft.post_id = p.id and p.files @> jsonb_build_array(jsonb_build_object(''path'', ft.path))), '''') else '''' end as hay) h'
      || ' where p.files <> ''[]''::jsonb'
      || ' and p.id in (select fx.post_id from public.post_file_texts fx where fx.body ilike any (array[' || array_to_string(every, ', ') || ']))'
      || ' and ' || array_to_string(by_hay, ' and ')
      || ' and not coalesce(p.deleted, false)' || until_t
      || ' and not exists (select 1 from t where t.id = p.id) order by p.created_at desc, p.id desc limit ' || cap || ')'
    || ' select * from (select * from t union all select * from f) u order by u.created_at desc, u.id desc limit ' || cap;
end
$$;

commit;
select 'עדכון 278 הותקן: my_recent, glance_compute ו-search_posts בלי עבודה לכל שורה' as status;
