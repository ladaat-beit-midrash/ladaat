-- לדעת · update 82: the personal part of "מה למדנו החודש" (Moshe, 11.11.2026)
-- Under the general summary, each member also reads a short summary of every closed forum they belong to (never a chat),
-- for a month in which a few members were active there. Written once per forum per month by the AI function, on the server only.
--   • forum_digests holds one row per forum and Hebrew month ("5787-02"). A member reads a row only if they may see that forum
--     (can_see_space: a member of it, and a married-only forum only for the married and the management). Nobody writes from the browser.
--   • forum_digest_source(space, from, to) is the only way a forum's content reaches the function: that forum's discussions, without a
--     deleted or hidden message, a deleted discussion, a closed (restricted) tag, or a married tag in a forum that is not itself married-only.
--   • forum_digest_due(member, from, to, period) lists the closed forums that still need a summary for that month and had enough activity:
--     for one member (their own forums, by member_sees_space, which keeps the married rule), or for all forums when member is null.
-- Both functions are for the function's service role only.

create table if not exists public.forum_digests (
  space_id   uuid not null references public.spaces(id) on delete cascade,
  period     text not null check (period ~ '^\d{4}-\d{2}$'),
  data       jsonb not null,
  made_at    timestamptz not null default now(),
  primary key (space_id, period)
);
alter table public.forum_digests enable row level security;
drop policy if exists forum_digests_read on public.forum_digests;
create policy forum_digests_read on public.forum_digests for select to authenticated
  using (public.can_see_space(space_id));
revoke all on public.forum_digests from public, anon;
revoke insert, update, delete on public.forum_digests from authenticated;
grant select on public.forum_digests to authenticated;

-- the discussion of one forum in a period, for its summary only
create or replace function public.forum_digest_source(p_space uuid, p_from timestamptz, p_to timestamptz)
returns table (thread_id uuid, title text, author uuid, name text, by_ai boolean, at timestamptz, body text)
language sql stable security definer set search_path = public as $$
  select th.id, th.title, po.author, coalesce(pr.name, ''), po.by_ai, po.created_at, left(po.text, 1500)
  from posts po
  join threads th on th.id = po.thread_id
  join spaces sp on sp.id = po.space_id
  left join profiles pr on pr.id = po.author
  where po.space_id = p_space and po.created_at >= p_from and po.created_at < p_to
    and sp.kind = 'forum' and not sp.is_public and sp.deleted_at is null
    and th.deleted_at is null
    and not po.deleted and po.hidden_at is null
    and (sp.married_only or not public.tags_married(th.tags))
    and not exists (select 1 from categories c where c.restricted and c.name = any(th.tags))
    and length(trim(po.text)) > 0
  order by th.id, po.created_at;
$$;
revoke all on function public.forum_digest_source(uuid, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.forum_digest_source(uuid, timestamptz, timestamptz) to service_role;

-- the closed forums that still need a summary for the period: enough members wrote there (not counting the AI), and enough messages
create or replace function public.forum_digest_due(p_member uuid, p_from timestamptz, p_to timestamptz, p_period text,
  p_min_people int default 2, p_min_posts int default 5)
returns table (space_id uuid, name text, people int, posts int)
language sql stable security definer set search_path = public as $$
  select sp.id, coalesce(nullif(sp.name, ''), 'פורום'), x.people, x.posts
  from spaces sp
  cross join lateral (
    select count(distinct s.author) filter (where not s.by_ai)::int people, count(*)::int posts
    from public.forum_digest_source(sp.id, p_from, p_to) s) x
  where sp.kind = 'forum' and not sp.is_public and sp.deleted_at is null
    and (p_member is null or public.member_sees_space(p_member, sp.id))
    and not exists (select 1 from forum_digests f where f.space_id = sp.id and f.period = p_period)
    and x.people >= p_min_people and x.posts >= p_min_posts
  order by x.posts desc;
$$;
revoke all on function public.forum_digest_due(uuid, timestamptz, timestamptz, text, int, int) from public, anon, authenticated;
grant execute on function public.forum_digest_due(uuid, timestamptz, timestamptz, text, int, int) to service_role;
