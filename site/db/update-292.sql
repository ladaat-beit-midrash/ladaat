-- update-292 (ספריית הבירורים, 22.12.2026; Moshe: "ספריית הבירורים... תשפר את זה"): when a summary goes on the shelf for the first time, whoever
-- wrote in that discussion gets one line in the bell: "הבירור ״X״, שכתבת בו, סוכם ונכנס לספרייה". It opens the discussion, so a member sees
-- that what he wrote in the open forum stayed, and is one click from writing again. Once per member and discussion: a summary that is taken
-- off the shelf, edited and approved again tells nobody twice. No one is told about his own approval, and nothing is told about a discussion
-- the member does not read. The function is update-289's beirur_approve with these lines added. Revert: update-292-revert.sql
-- privacy: רק למי שכתב בדיון, ורק אם beirur_place_ok (בתוך beirur_guard), member_sees_space ו-thread_open_to; בהתראה רק כותרת הדיון, שהחבר כבר רואה
-- privacy-test: site/tools/staging/sql-tests.js 292 (מי מקבל ומי לא)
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
    select w.author, 'beirur', 'הבירור ״' || left(t.title, 80) || '״, שכתבת בו, סוכם ונכנס לספרייה',
      jsonb_build_object('s', t.space_id, 't', t.id)
    from (select distinct p.author from posts p where p.thread_id = p_thread and not p.deleted and not p.by_ai and p.hidden_at is null and p.author is not null) w
    join profiles pr on pr.id = w.author and pr.removed_at is null
    where w.author <> (select auth.uid())
      and public.member_sees_space(w.author, t.space_id) and public.thread_open_to(t.id, w.author)
      and not exists (select 1 from notifications n where n.to_member = w.author and n.kind = 'beirur'
        and n.target ->> 't' = t.id::text and n.text like 'הבירור ״%, שכתבת בו, סוכם%');
end $$;
revoke all on function public.beirur_approve(uuid) from public, anon;
grant execute on function public.beirur_approve(uuid) to authenticated;
