-- לדעת · update 93: a notice when a new discussion opens in an open forum, and following a topic (Moshe, 12.11.2026)
-- 1. notes_on_new_thread: the first message of a discussion in an open forum leaves every member who may see it a quiet notice
--    (kind 'newthread'), never the author, someone tagged in it, or someone who already hears of this author as a favorite.
--    A member who follows one of its topics (prefs.tagFollow) gets it with the topic named (target.g).
--    A member who switched the kind off (prefs.kinds.newthread = false) gets nothing. note_send checks that the member may see it.
-- 2. mail_claim: such a notice waits for the daily or weekly letter, even for a member mailed at once (freq 'now'), unless the member
--    chose prefs.newThreads = 'now' or follows the topic. The rest of mail_claim is update-42's, unchanged.
-- Safe to run again.

create or replace function public.notes_on_new_thread() returns trigger
language plpgsql security definer set search_path = public as $$
declare who text; th record; sp record;
begin
  if auth.uid() is null or new.author is null or new.thread_id is null then return new; end if;
  if exists (select 1 from posts p where p.thread_id = new.thread_id and p.id <> new.id) then return new; end if;
  select id, kind, is_public, deleted_at into sp from spaces where id = new.space_id;
  if sp.id is null or sp.kind <> 'forum' or not sp.is_public or sp.deleted_at is not null then return new; end if;
  select title, tags into th from threads where id = new.thread_id;
  select name into who from profiles where id = new.author; who := coalesce(who, 'מישהו');
  perform public.note_send(p.id, 'newthread',
      who || ' פתח דיון חדש: "' || coalesce(th.title, '') || '"' || case when g.tag is not null then ' (בנושא ' || g.tag || ')' else '' end,
      jsonb_build_object('s', new.space_id, 't', new.thread_id, 'p', new.id, 'g', g.tag))
    from profiles p
    left join lateral (
      select x as tag from jsonb_array_elements_text(case when jsonb_typeof(p.prefs->'tagFollow') = 'array' then p.prefs->'tagFollow' else '[]'::jsonb end) x
       where x = any (coalesce(th.tags, '{}')) limit 1) g on true
   where p.id <> new.author
     and not (p.id = any (coalesce(new.mentions, '{}')))
     and coalesce(p.prefs->'kinds'->>'newthread', 'true') <> 'false'
     and not exists (select 1 from member_favorites f where f.member_id = p.id and f.favorite_id = new.author and f.notify)
     and not exists (select 1 from auth.users u where u.id = p.id and u.banned_until > now());
  return new;
end $$;
revoke all on function public.notes_on_new_thread() from public, anon, authenticated;
drop trigger if exists notes_on_new_thread on public.posts;
create trigger notes_on_new_thread after insert on public.posts for each row execute function public.notes_on_new_thread();

CREATE OR REPLACE FUNCTION public.mail_claim(key text, mode text, member uuid DEFAULT NULL::uuid)
 RETURNS TABLE(member_id uuid, email text, name text, title text, kind text, prev timestamp with time zone, notes jsonb, hot jsonb)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
#variable_conflict use_column
declare
  room int;
begin
  if key is null or key <> (select decrypted_secret from vault.decrypted_secrets where name = 'mail_hook_key') then
    raise exception 'bad key';
  end if;
  perform pg_advisory_xact_lock(hashtext('ladaat-mail'));
  insert into mail_state (member_id, last_mailed_at, last_tag_at)
    select p.id, p.joined_at, p.joined_at from profiles p on conflict do nothing;
  room := 95 - coalesce((select n from mail_count where day = (now() at time zone 'Asia/Jerusalem')::date), 0);
  if room <= 0 then return; end if;

  create temp table if not exists pg_temp.claim (
    member_id uuid, email text, name text, title text, kind text, prev timestamptz, notes jsonb, hot jsonb) on commit drop;
  truncate pg_temp.claim;

  with pr as (
    select p.id, p.email, p.name, p.title, ms.last_mailed_at, ms.last_tag_at, ms.last_weekly_at,
      coalesce(p.prefs->>'freq', 'day') as freq,
      coalesce((p.prefs->>'tagMail')::boolean, true) as tag_mail,
      coalesce((p.prefs->>'weekly')::boolean, true) as weekly,
      coalesce(p.prefs->'kinds', '{}'::jsonb) as kinds,
      coalesce(p.prefs->>'newThreads', 'digest') = 'now' as new_now
    from profiles p join mail_state ms on ms.member_id = p.id
    where p.email not like '%.invalid'
      and (member is null or p.id = member)
      and not exists (select 1 from auth.users u where u.id = p.id and u.banned_until > now())
  ),
  upd as (
    select pr.id, 'updates'::text as kind, pr.last_mailed_at as prev,
      (select jsonb_agg(jsonb_build_object('id', x.id, 'text', x.text, 'kind', x.kind, 'ts', x.created_at, 'p', x.target->>'p') order by x.created_at desc)
         from (select n.* from notifications n
                where n.to_member = pr.id and n.created_at > pr.last_mailed_at and n.created_at <= now()
                  and not (pr.freq = 'now' and n.kind in ('like', 'tag'))
                  -- update 93: a new discussion waits for the daily or weekly letter, unless the member asked for it at once or follows its topic
                  and not (pr.freq = 'now' and n.kind = 'newthread' and not pr.new_now and coalesce(n.target->>'g', '') = '')
                  and coalesce(pr.kinds->>n.kind, 'true') <> 'false'
                  and not exists (select 1 from follows f where f.member_id = pr.id and not f.following and f.thread_id::text = n.target->>'t')
                  and note_visible_to(pr.id, n.target)
                order by n.created_at desc limit 60) x) as notes
    from pr
    where (mode = 'now' and pr.freq = 'now' and pr.last_mailed_at < now() - interval '1 minute')
       or (mode = 'day' and pr.freq = 'day')
       or (mode = 'week' and (pr.freq = 'week'
             or (pr.freq = 'fortnight' and pr.last_mailed_at < now() - interval '13 days')
             or (pr.freq = 'month' and pr.last_mailed_at < now() - interval '27 days')))
       or (mode = 'test')
  ),
  tg as (
    select pr.id, 'tag'::text as kind, pr.last_tag_at as prev,
      (select jsonb_agg(jsonb_build_object('id', n.id, 'text', n.text, 'kind', n.kind, 'ts', n.created_at, 'p', n.target->>'p') order by n.created_at desc)
         from notifications n
        where n.to_member = pr.id and n.created_at > greatest(pr.last_tag_at, now() - interval '2 days') and n.created_at <= now()
          and (n.kind = 'tag' or (n.kind = 'like' and pr.freq = 'now'))
          and coalesce(pr.kinds->>n.kind, 'true') <> 'false'
          and not exists (select 1 from follows f where f.member_id = pr.id and not f.following and f.thread_id::text = n.target->>'t')
          and note_visible_to(pr.id, n.target)) as notes
    from pr
    where mode = 'day' and (pr.freq = 'now' or (pr.freq = 'off' and pr.tag_mail))
  ),
  wk as (
    select pr.id, 'weekly'::text as kind, pr.last_weekly_at as prev,
      (select jsonb_agg(h order by (h->>'n')::int desc) from (
         select jsonb_build_object('t', t.id, 'title', t.title, 'n', count(*)) as h
           from posts po join threads t on t.id = po.thread_id
          where po.created_at > now() - interval '7 days' and not po.deleted and po.hidden_at is null and t.deleted_at is null
            and note_visible_to(pr.id, jsonb_build_object('s', t.space_id))
            and thread_open_to(t.id, pr.id)
          group by t.id, t.title order by count(*) desc limit 3) x) as hot
    from pr
    where mode = 'week' and pr.weekly and (pr.last_weekly_at is null or pr.last_weekly_at < now() - interval '6 days')
  )
  insert into pg_temp.claim
  select pr.id, pr.email, pr.name, pr.title, x.kind, x.prev, x.notes, x.hot
  from (
    select upd.id, upd.kind, upd.prev, upd.notes, null::jsonb as hot from upd where upd.notes is not null or mode = 'test'
    union all select tg.id, tg.kind, tg.prev, tg.notes, null from tg where tg.notes is not null
    union all select wk.id, wk.kind, wk.prev, null, wk.hot from wk where wk.hot is not null
  ) x join pr on pr.id = x.id
  limit room;

  update mail_state s set last_mailed_at = now() from pg_temp.claim c where c.member_id = s.member_id and c.kind = 'updates' and mode <> 'test';
  update mail_state s set last_tag_at = now() from pg_temp.claim c where c.member_id = s.member_id and c.kind = 'tag';
  update mail_state s set last_weekly_at = now() from pg_temp.claim c where c.member_id = s.member_id and c.kind = 'weekly';
  insert into mail_count (day, n) select (now() at time zone 'Asia/Jerusalem')::date, count(*) from pg_temp.claim having count(*) > 0
    on conflict (day) do update set n = mail_count.n + excluded.n;

  return query select * from pg_temp.claim;
end $$;
