-- לדעת · update 121: חברים חדשים ו״עוזר AI: קוד אתי״ (משה, 15.11.2026)
-- 1. בשישים הימים הראשונים של חבר (profiles.joined_at), העוזר קורא את הודעותיו בזהירות מעט רבה יותר:
--    guard_history אומר לו ״חבר חדש״, ו-guard_put מוריד את הסף לרמה 2 מ-0.75 ל-0.65.
-- 2. guard_newcomers_review(), פעם ביום (cron, לא בשבת ובחג): חבר שעברו לו 60 יום נבדק.
--    היו סימונים שלא נדחו (רמה 2 ומעלה, או 3 סימונים לפחות)? נשאר במעקב עוד 60 יום, וההנהלה מקבלת התראה. לא היו? משתחרר לרמה הרגילה.
--    כשהמעקב נגמר, אותה בדיקה שוב.
-- 3. החברים לא רואים את הכלל ואת המצב שלהם: guard_watch בלי מדיניות RLS, ונגיש רק לפונקציות השרת.
--    חשבונות הבדיקה (no_rank, וחשבון הבדיקה של משה) מדולגים.
-- 4. חברים שהצטרפו לפני יותר מ-90 יום לא נבדקים בדיעבד.

create table if not exists public.guard_watch (
  member_id uuid primary key references public.profiles(id) on delete cascade,
  status text not null check (status in ('watch', 'released')),
  until timestamptz,
  reason text,
  updated_at timestamptz not null default now()
);
alter table public.guard_watch enable row level security;
revoke all on public.guard_watch from anon, authenticated;

-- 'new' in the first 60 days, 'watch' while kept under watch, null otherwise (and always null for the test accounts)
create or replace function public.guard_newcomer(a uuid) returns text
language sql stable security definer set search_path = public as $$
  select case
    when a is null or a = '50d832e4-4cbe-47dd-9482-544e40d8c7e4'::uuid then null
    when exists (select 1 from guard_watch w where w.member_id = a and w.status = 'watch') then 'watch'
    when exists (select 1 from profiles p where p.id = a and not coalesce(p.no_rank, false) and p.joined_at > now() - interval '60 days') then 'new'
  end;
$$;
revoke all on function public.guard_newcomer(uuid) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.guard_history(key text, p_authors uuid[])
 RETURNS TABLE(author uuid, summary text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.guard_key_ok(key) then raise exception 'bad key'; end if;
  return query
  select a.id,
    nullif(concat_ws('; ',
      (select case public.guard_newcomer(a.id) when 'new' then 'חבר חדש (פחות מ-60 יום מהצטרפותו): קרא בזהירות מעט רבה יותר'
         when 'watch' then 'במעקב אחרי 60 הימים הראשונים: היו סימונים' end),
      (select 'סימונים ב-60 יום: ' || string_agg(c.category || '×' || c.n, ', ') from
         (select q.category, count(*) n from moderation_queue q join posts p on p.id = q.post_id
           where p.author = a.id and q.kind = 'flag' and q.created_at > now() - interval '60 days' and q.status not in ('ignored', 'rejected') group by q.category) c),
      (select 'דפוס בשרשורים: ' || string_agg(distinct x->>'pattern', ' / ') from moderation_queue q, jsonb_array_elements(case when q.kind = 'thread' and left(coalesce(q.note, ''), 1) = '[' then q.note::jsonb else '[]'::jsonb end) x
         where q.kind = 'thread' and q.created_at > now() - interval '60 days' and q.status <> 'ignored' and (x->>'author_id') = a.id::text)
    ), '')
  from unnest(p_authors) as a(id);
end $function$;

CREATE OR REPLACE FUNCTION public.guard_put(key text, p_mode text, p jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare f jsonb; lv int; conf real; new_id bigint; g uuid;
begin
  if not public.guard_key_ok(key) then raise exception 'bad key'; end if;
  if p_mode = 'sweep' then
    insert into guard_seen (post_id, swept_at, urgent, look)
    select (x #>> '{}')::uuid, now(), coalesce(p->'urgent', '[]') ? (x #>> '{}'), coalesce(p->'look', '[]') ? (x #>> '{}')
    from jsonb_array_elements(coalesce(p->'ids', '[]')) x where exists (select 1 from posts where id = (x #>> '{}')::uuid)
    on conflict (post_id) do update set swept_at = now(), urgent = excluded.urgent, look = excluded.look;
  elsif p_mode = 'review' then
    insert into guard_seen (post_id, reviewed_at, model)
    select (x #>> '{}')::uuid, now(), left(p->>'model', 60) from jsonb_array_elements(coalesce(p->'ids', '[]')) x where exists (select 1 from posts where id = (x #>> '{}')::uuid)
    on conflict (post_id) do update set reviewed_at = now(), model = excluded.model;
    update guard_seen s set truth = least(3, greatest(1, (t->>'score')::int)), word = left(t->>'word', 60)
      from jsonb_array_elements(coalesce(p->'truth', '[]')) t where s.post_id::text = t->>'id' and (t->>'score') ~ '^[123]$';
    for f in select * from jsonb_array_elements(coalesce(p->'flags', '[]')) loop
      if not exists (select 1 from posts where id::text = f->>'id') then continue; end if;
      lv := least(3, greatest(1, coalesce(nullif(f->>'level', '')::int, 1)));
      conf := coalesce(nullif(f->>'confidence', '')::real, 0);
      -- the code enforces the threshold again (הנחיות-משגיח.md); for a new member or one under watch it is a little lower (update-121)
      if lv >= 2 and conf < (case when public.guard_newcomer((select author from posts where id::text = f->>'id')) is null then 0.75 else 0.65 end) then lv := 1; end if;
      insert into moderation_queue (kind, post_id, level, category, quote, why, action, note, confidence, model)
      values ('flag', (f->>'id')::uuid, lv, left(f->>'category', 2), left(f->>'quote', 300), left(f->>'why', 600), left(f->>'action', 20), left(f->>'note', 600), conf, left(p->>'model', 60))
      on conflict (post_id, kind) where kind in ('flag', 'gem') do nothing
      returning id into new_id;
      -- an urgent one is told to the guards at once (the others wait in the queue)
      if new_id is not null and lv = 3 then
        insert into notifications (to_member, kind, text, target, from_member)
        select g2.id, 'admin', 'בדיקה דחופה: הודעה שמחכה להחלטה', jsonb_build_object('admin', 'guard'), null
        from (select id from profiles where is_admin and removed_at is null union select member_id from guard_committee) g2(id)
        where not public.guard_married((f->>'id')::uuid, null) or public.married_ok(g2.id);   -- married-only content: married guards only
      end if;
    end loop;
    insert into moderation_queue (kind, post_id, level, why, truth, model)
    select 'gem', (x->>'id')::uuid, 1, left(x->>'why', 600), 3, left(p->>'model', 60)
    from jsonb_array_elements(coalesce(p->'gems', '[]')) x where exists (select 1 from posts where id::text = x->>'id')
    on conflict (post_id, kind) where kind in ('flag', 'gem') do nothing;
  elsif p_mode = 'thread' then
    g := nullif(p->>'thread_id', '')::uuid;
    lv := coalesce(nullif(p->>'level', '')::int, 0);
    if g is not null then
      -- note keeps the writers' patterns as json ({author_id, author, pattern}), for guard_history. A thread with nothing to see is kept as
      -- 'seen', so the weekly look does not read it again the same week
      insert into moderation_queue (kind, thread_id, level, why, quote, note, model, status)
      values ('thread', g, greatest(0, least(lv, 2)), left(p->>'pattern', 600), left(p->>'good', 300), coalesce(p->'authors', '[]')::text, left(p->>'model', 60),
        case when lv >= 1 then 'open' else 'seen' end);
    end if;
  else raise exception 'bad mode';
  end if;
end $function$;

-- the daily look at the members whose 60 days (or whose watch) came to an end
create or replace function public.guard_newcomers_review() returns int
language plpgsql security definer set search_path = public as $$
declare r record; n_flags int; n_high int; done int := 0;
begin
  if public.is_quiet() then return 0; end if;
  for r in
    select p.id, p.name, coalesce(w.updated_at, p.joined_at) as since, w.status
    from profiles p left join guard_watch w on w.member_id = p.id
    where p.removed_at is null and not coalesce(p.no_rank, false) and p.id <> '50d832e4-4cbe-47dd-9482-544e40d8c7e4'::uuid
      and ((w.member_id is null and p.joined_at <= now() - interval '60 days' and p.joined_at > now() - interval '90 days')
        or (w.status = 'watch' and w.until <= now()))
  loop
    select count(*), count(*) filter (where q.level >= 2) into n_flags, n_high
    from moderation_queue q join posts po on po.id = q.post_id
    where po.author = r.id and q.kind in ('flag', 'self') and q.created_at >= r.since and q.status not in ('ignored', 'rejected');
    if n_high >= 1 or n_flags >= 3 then
      insert into guard_watch (member_id, status, until, reason, updated_at)
      values (r.id, 'watch', now() + interval '60 days', 'סימונים שלא נדחו: ' || n_flags || ', מהם ברמה 2 ומעלה: ' || n_high, now())
      on conflict (member_id) do update set status = 'watch', until = excluded.until, reason = excluded.reason, updated_at = now();
      -- the management only (the flags may be in married-only content, which not every committee member may know of)
      insert into notifications (to_member, kind, text, target, from_member)
      select a.id, 'admin', 'עוזר AI: קוד אתי · ' || r.name || ' ' || case when r.status = 'watch' then 'נשאר במעקב עוד 60 יום' else 'סיים 60 יום ראשונים, ונשאר במעקב' end
        || ' (סימונים שלא נדחו: ' || n_flags || '). החבר אינו יודע על כך.', jsonb_build_object('admin', 'guard'), null
      from profiles a where a.is_admin and a.removed_at is null;
    else
      insert into guard_watch (member_id, status, until, reason, updated_at) values (r.id, 'released', null, null, now())
      on conflict (member_id) do update set status = 'released', until = null, reason = null, updated_at = now();
    end if;
    done := done + 1;
  end loop;
  return done;
end $$;
revoke all on function public.guard_newcomers_review() from public, anon, authenticated;

-- the daily run (Israel morning); only where pg_cron is (the staging project has none)
do $d$ begin
  if to_regnamespace('cron') is not null then
    perform cron.unschedule('ladaat-guard-newcomers') where exists (select 1 from cron.job where jobname = 'ladaat-guard-newcomers');
    perform cron.schedule('ladaat-guard-newcomers', '40 7 * * *', 'select public.guard_newcomers_review()');
  end if;
end $d$;
