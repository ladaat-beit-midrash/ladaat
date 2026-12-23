-- update-292 (סיכומי סוגיות, 22.12.2026; Moshe: "ספריית הבירורים... תשפר את זה"): when a summary goes on the shelf for the first time, whoever
-- wrote in that discussion gets one line in the bell: "הסוגיה ״X״, שכתבת בה, סוכמה ב״סיכומי סוגיות״". It opens the discussion, so a member sees
-- that what he wrote in the open forum stayed, and is one click from writing again. Once per member and discussion: a summary that is taken
-- off the shelf, edited and approved again tells nobody twice. No one is told about his own approval, and nothing is told about a discussion
-- the member does not read. The function is update-289's beirur_approve with these lines added. Revert: update-292-revert.sql
-- privacy: רק למי שכתב בדיון, ורק אם beirur_place_ok (בתוך beirur_guard), member_sees_space ו-thread_open_to; בהתראה רק כותרת הדיון, שהחבר כבר רואה
-- privacy-test: site/tools/staging/sql-tests.js 292 (מי מקבל ומי לא)
-- privacy-review: המנהל, 23.12.2026: security definer עם search_path קבוע; ההתראה רק לכותבים שעדיין רואים את המקום והדיון (member_sees_space, thread_open_to), לא לעצמו, פעם אחת לכל חבר ודיון; beirur_guard שומר על כלל המקום של 289; ההרשאות כמו ב-289. שמות האומרים בסיכום אושרו בידי משה ב-23.12 (״להעלות עם שמות״), ומופיעים רק בסיכום של דיון מפורום פתוח, שבו השמות כבר גלויים לכל החברים.
create or replace function public.beirur_approve(p_thread uuid) returns void
language plpgsql security definer set search_path = public as $$
declare b beirur_library; t threads;
begin
  b := public.beirur_guard(p_thread);
  if b.state <> 'draft' then raise exception 'only a draft is approved' using errcode = '22023'; end if;
  if b.data is null or btrim(coalesce(b.data ->> 'question', '')) = '' or btrim(coalesce(b.data ->> 'reached', '')) = '' or b.domain is null then
    raise exception 'the question, where it reached and the domain are needed' using errcode = '22023';
  end if;
  -- a message that was deleted or hidden after the draft was written may still be in it: the draft is written again, from what is left
  if (select count(*) from posts p where p.thread_id = p_thread and not p.deleted and not p.by_ai and p.hidden_at is null and p.author is not null) < b.posts_seen then
    raise exception 'a message was removed since the draft was written' using errcode = '22023';
  end if;
  update beirur_library set state = 'approved', approved_by = (select auth.uid()), approved_at = now() where thread_id = p_thread;
  select * into t from threads where id = p_thread;
  insert into notifications (to_member, kind, text, target)
    select w.author, 'beirur', 'הסוגיה ״' || left(t.title, 80) || '״, שכתבת בה, סוכמה ב״סיכומי סוגיות״',
      jsonb_build_object('s', t.space_id, 't', t.id)
    from (select distinct p.author from posts p where p.thread_id = p_thread and not p.deleted and not p.by_ai and p.hidden_at is null and p.author is not null) w
    join profiles pr on pr.id = w.author and pr.removed_at is null
    where w.author <> (select auth.uid())
      and public.member_sees_space(w.author, t.space_id) and public.thread_open_to(t.id, w.author)
      and not exists (select 1 from notifications n where n.to_member = w.author and n.kind = 'beirur'
        and n.target ->> 't' = t.id::text and n.text like 'הסוגיה ״%, שכתבת בה, סוכמה%');
end $$;
revoke all on function public.beirur_approve(uuid) from public, anon;
grant execute on function public.beirur_approve(uuid) to authenticated;

-- the words of the offer in the bell, with the new name (Moshe 23.12.2026); the rule itself is update-289's
create or replace function public.beirur_offer_run(p_max int default 3) returns int
language plpgsql security definer set search_path = public as $$
declare n int := 0; r record; owner uuid; tgt uuid; via boolean;
begin
  owner := coalesce(
    (select o.member_id from beirur_owners o join profiles p on p.id = o.member_id where p.removed_at is null order by o.sort limit 1),
    (select p.id from profiles p where p.is_admin and p.removed_at is null order by p.joined_at limit 1));
  for r in
    select s.id, s.title, s.space_id, s.author, s.n,
      (exists (select 1 from member_days d where d.member_id = s.author and d.day >= (now() at time zone 'Asia/Jerusalem')::date - 21)
        and exists (select 1 from profiles pr where pr.id = s.author and pr.removed_at is null and not pr.read_only)) as active
    from (
      select t.id, t.title, t.space_id, t.author, count(*) as n, count(distinct p.author) as writers, max(p.created_at) as last_at
      from threads t join posts p on p.thread_id = t.id
      where public.beirur_place_ok(t.id) and not p.deleted and not p.by_ai and p.hidden_at is null and p.author is not null
        and not exists (select 1 from beirur_library b where b.thread_id = t.id)
      group by t.id, t.title, t.space_id, t.author
    ) s
    where s.writers >= 3 and s.n >= 6 and s.last_at <= now() - interval '4 days' and s.last_at >= now() - interval '30 days'
    order by s.last_at desc
  loop
    exit when n >= greatest(1, least(coalesce(p_max, 3), 10));
    via := not r.active;
    tgt := case when via then owner else r.author end;
    continue when tgt is null;
    if via then
      -- Moshe's account: one a day
      continue when exists (select 1 from beirur_library b where b.owner_route and b.offered_at > now() - interval '20 hours');
    else
      -- an active opener: one a week
      continue when exists (select 1 from beirur_library b where b.offered_to = tgt and not b.owner_route and b.offered_at > now() - interval '7 days');
    end if;
    insert into beirur_library (thread_id, space_id, state, offered_to, owner_route, posts_seen)
      values (r.id, r.space_id, 'offered', tgt, via, r.n) on conflict (thread_id) do nothing;
    continue when not found;
    insert into notifications (to_member, kind, text, target)
      values (tgt, 'beirur',
        case when via then 'הפותח לא פעיל כבר זמן. לסכם את הסוגיה ״' || left(r.title, 80) || '״?'
             else 'לסכם את הסוגיה ״' || left(r.title, 80) || '״?' end,
        jsonb_build_object('s', r.space_id, 't', r.id));
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.beirur_offer_run(int) from public, anon, authenticated;
grant execute on function public.beirur_offer_run(int) to service_role;
