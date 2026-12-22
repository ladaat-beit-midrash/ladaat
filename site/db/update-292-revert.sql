-- revert of update-292: beirur_approve as in update-289 (no line in the bell to the writers). Lines already sent stay in the bell.
create or replace function public.beirur_approve(p_thread uuid) returns void
language plpgsql security definer set search_path = public as $$
declare b beirur_library;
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
end $$;
revoke all on function public.beirur_approve(uuid) from public, anon;
grant execute on function public.beirur_approve(uuid) to authenticated;
