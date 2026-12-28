-- update-299-revert: beirur_can, ‏beirur_draft_claim ו-beirur_decline כמו ב-update-289, בלי ההזמנות

create or replace function public.beirur_can(p_thread uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select (select auth.uid()) is not null and public.is_member()
    and (public.is_admin() or exists (select 1 from threads t where t.id = p_thread and t.author = (select auth.uid())));
$$;

create or replace function public.beirur_draft_claim(p_thread uuid, p_member uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b beirur_library; t threads; r jsonb;
begin
  select * into t from threads where id = p_thread;
  if not found then return jsonb_build_object('error', 'gone'); end if;
  if not exists (select 1 from profiles pr where pr.id = p_member and pr.removed_at is null and not pr.read_only
      and (pr.is_admin or pr.id = t.author)) then return jsonb_build_object('error', 'not_allowed'); end if;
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

create or replace function public.beirur_decline(p_thread uuid) returns void
language plpgsql security definer set search_path = public as $$
declare b beirur_library;
begin
  b := public.beirur_guard(p_thread);
  if b.state not in ('offered', 'draft') then raise exception 'nothing to put down' using errcode = '22023'; end if;
  update beirur_library set state = 'declined', data = null, domain = null, drafting_at = null, edited_by = (select auth.uid()), edited_at = now() where thread_id = p_thread;
end $$;

drop function if exists public.beirur_invite(uuid, uuid);
drop function if exists public.beirur_candidates(uuid);
drop function if exists public.beirur_invited();
drop function if exists public.beirur_helper(uuid, uuid);
alter table public.beirur_library drop column if exists helpers;
