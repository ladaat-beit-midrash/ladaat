-- update-300-revert: רק ההנהלה מזמינה, כמו ב-update-299

-- whom the management may invite: who wrote in the discussion, sees it, may write, and is not its opener or already invited
create or replace function public.beirur_candidates(p_thread uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select pr.id from threads t join profiles pr on pr.removed_at is null and not pr.read_only and pr.id <> coalesce(t.author, pr.id)
   where public.is_admin() and t.id = p_thread and public.beirur_place_ok(t.id)
     and exists (select 1 from posts p where p.thread_id = t.id and p.author = pr.id and not p.deleted and not p.by_ai and p.hidden_at is null)
     and not exists (select 1 from beirur_library b where b.thread_id = t.id and pr.id = any(b.helpers))
     and public.member_sees_space(pr.id, t.space_id) and public.thread_open_to(t.id, pr.id)
   order by pr.name;
$$;
revoke all on function public.beirur_candidates(uuid) from public, anon;
grant execute on function public.beirur_candidates(uuid) to authenticated;

create or replace function public.beirur_invite(p_thread uuid, p_member uuid) returns void
language plpgsql security definer set search_path = public as $$
declare t threads;
begin
  if (select auth.uid()) is null or not public.is_admin() or public.is_read_only() then raise exception 'management only' using errcode = '42501'; end if;
  if not exists (select 1 from beirur_library b where b.thread_id = p_thread and b.state in ('offered', 'draft')) then
    raise exception 'no summary waiting here' using errcode = '22023';
  end if;
  select * into t from threads where id = p_thread;
  if not (public.member_sees_space(p_member, t.space_id) and public.thread_open_to(t.id, p_member))
     or not exists (select 1 from public.beirur_candidates(p_thread) c where c = p_member) then
    raise exception 'this member cannot be invited here' using errcode = '22023';
  end if;
  update beirur_library set helpers = array_append(helpers, p_member) where thread_id = p_thread;
  insert into notifications (to_member, kind, text, target)
    values (p_member, 'beirur', 'לסכם את הבירור ״' || left(t.title, 80) || '״ לספרייה?', jsonb_build_object('s', t.space_id, 't', t.id));
end $$;
revoke all on function public.beirur_invite(uuid, uuid) from public, anon;
grant execute on function public.beirur_invite(uuid, uuid) to authenticated;

drop function if exists public.beirur_inviter(uuid);
