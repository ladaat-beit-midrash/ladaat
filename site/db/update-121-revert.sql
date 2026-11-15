-- לדעת · update 121 (revert): בלי כלל החברים החדשים. guard_history ו-guard_put חוזרים לנוסח של update-99.
do $d$ begin if to_regnamespace('cron') is not null then perform cron.unschedule('ladaat-guard-newcomers') where exists (select 1 from cron.job where jobname = 'ladaat-guard-newcomers'); end if; end $d$;
drop function if exists public.guard_newcomers_review();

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
      if lv >= 2 and conf < 0.75 then lv := 1; end if;   -- the code enforces the threshold again (הנחיות-משגיח.md)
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

drop function if exists public.guard_newcomer(uuid);
drop table if exists public.guard_watch;
