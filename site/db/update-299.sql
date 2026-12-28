-- update-299 (משה 28.12.2026, פנייה 6bb3052b: ״תן ליוסי כהן ולאליהו כץ אופציה ותזכורת בפעמון לסכם את זה״)
-- ההנהלה מצרפת לסיכום של דיון חברים שכתבו בו ורואים אותו (beirur_library.helpers). חבר שהוזמן יכול לכתוב טיוטה, לערוך ולאשר כמו הפותח,
-- ומקבל שורה בפעמון. ״לא לסכם״ שלו מוציא רק אותו. אפשר להריץ פעמיים. ביטול: update-299-revert.sql
-- privacy: ההזמנה רק למי שכתב בדיון ועובר member_sees_space וגם thread_open_to, ונבדק שוב בכל פעולה (beirur_helper). העמודה helpers לא
-- privacy-review: המנהל, 28.12.2026: הזמנה רק בידי מנהל, רק למי שכתב בדיון ורואה אותו; beirur_helper נבדק בכל פעולה ונלקח מ-authenticated
--   ניתנת לקריאה לחברים; כל אחד שואל רק על עצמו (beirur_invited), ורשימת המועמדים להנהלה בלבד.

alter table public.beirur_library add column if not exists helpers uuid[] not null default '{}';

-- invited, and still allowed to read the discussion
create or replace function public.beirur_helper(p_thread uuid, p_member uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from beirur_library b join threads t on t.id = b.thread_id
    where b.thread_id = p_thread and p_member = any(b.helpers)
      and public.member_sees_space(p_member, t.space_id) and public.thread_open_to(t.id, p_member));
$$;
revoke all on function public.beirur_helper(uuid, uuid) from public, anon, authenticated;

create or replace function public.beirur_invited() returns setof uuid
language sql stable security definer set search_path = public as $$
  select b.thread_id from beirur_library b where public.is_member() and public.beirur_helper(b.thread_id, (select auth.uid()));
$$;
revoke all on function public.beirur_invited() from public, anon;
grant execute on function public.beirur_invited() to authenticated;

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

create or replace function public.beirur_can(p_thread uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select (select auth.uid()) is not null and public.is_member()
    and (public.is_admin() or exists (select 1 from threads t where t.id = p_thread and t.author = (select auth.uid()))
      or public.beirur_helper(p_thread, (select auth.uid())));
$$;

create or replace function public.beirur_draft_claim(p_thread uuid, p_member uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b beirur_library; t threads; r jsonb;
begin
  select * into t from threads where id = p_thread;
  if not found then return jsonb_build_object('error', 'gone'); end if;
  if not exists (select 1 from profiles pr where pr.id = p_member and pr.removed_at is null and not pr.read_only
      and (pr.is_admin or pr.id = t.author or public.beirur_helper(p_thread, pr.id))) then return jsonb_build_object('error', 'not_allowed'); end if;
  if not public.beirur_place_ok(p_thread) then return jsonb_build_object('error', 'place'); end if;
  select * into b from beirur_library where thread_id = p_thread for update;
  if not found or b.state not in ('offered', 'draft') then return jsonb_build_object('error', 'state'); end if;
  if b.drafting_at is not null and b.drafting_at > now() - interval '3 minutes' then return jsonb_build_object('error', 'busy'); end if;
  if b.state = 'draft' and b.drafted_at is not null and b.drafted_at > now() - interval '1 minute' then return jsonb_build_object('error', 'soon'); end if;
  update beirur_library set drafting_at = now() where thread_id = p_thread;
  select jsonb_build_object('title', t.title, 'tags', coalesce(to_jsonb(t.tags), '[]'::jsonb), 'domain', public.beirur_tag_domain(t.tags), 'n', c.n,
    'posts', coalesce(c.posts, '[]'::jsonb)) into r
  from (select count(*) as n, (select jsonb_agg(x order by x ->> 'at') from (
      select jsonb_build_object('author', p.author, 'text', left(p.text, 1500), 'at', p.created_at) x
      from posts p where p.thread_id = p_thread and not p.deleted and not p.by_ai and p.hidden_at is null and p.author is not null
      order by p.created_at desc limit 120) z) as posts
    from posts p where p.thread_id = p_thread and not p.deleted and not p.by_ai and p.hidden_at is null and p.author is not null) c;
  return r;
end $$;
revoke all on function public.beirur_draft_claim(uuid, uuid) from public, anon, authenticated;
grant execute on function public.beirur_draft_claim(uuid, uuid) to service_role;

create or replace function public.beirur_decline(p_thread uuid) returns void
language plpgsql security definer set search_path = public as $$
declare b beirur_library;
begin
  b := public.beirur_guard(p_thread);
  if b.state not in ('offered', 'draft') then raise exception 'nothing to put down' using errcode = '22023'; end if;
  -- an invited member who is not the opener nor the management only takes himself out; the offer stays for the others
  if not public.is_admin() and not exists (select 1 from threads t where t.id = p_thread and t.author = (select auth.uid())) then
    update beirur_library set helpers = array_remove(helpers, (select auth.uid())) where thread_id = p_thread;
    return;
  end if;
  update beirur_library set state = 'declined', data = null, domain = null, drafting_at = null, edited_by = (select auth.uid()), edited_at = now() where thread_id = p_thread;
end $$;

select 'עדכון 299 הותקן: הזמנה לסכם' as status;
