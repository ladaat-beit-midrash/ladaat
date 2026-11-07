-- ============================================================================
-- לדעת · undo of update 57: circles and married-only content
--   Brings back the versions of updates 24, 31, 33, 40, 47, 54 and 56, and the rules of update 33.
--   DROPS the statuses the management set (member_marital), the married marks of tags and spaces, and spaces.circle.
--   The circles stay as ordinary private forums and chats with the same members. The tag "לנשואים" is removed from
--   the list of tags; discussions that carried it keep the word in their tags, and become visible to all who see the space.
-- ============================================================================

-- update-58 watches spaces.married_only with a trigger of its own; it goes first, or dropping the column below fails
drop trigger if exists note_access_change_married on public.spaces;

-- the rules, as in updates 31 and 33
drop policy if exists "closed tags hide threads" on public.threads;
create policy "closed tags hide threads" on public.threads as restrictive for select using (public.tags_open_to(tags));
drop policy if exists "closed tags guard thread writes" on public.threads;
create policy "closed tags guard thread writes" on public.threads as restrictive for insert with check (public.tags_open_to(tags));
drop policy if exists "closed tags guard thread edits" on public.threads;
create policy "closed tags guard thread edits" on public.threads as restrictive for update using (public.tags_open_to(tags)) with check (public.tags_open_to(tags));
drop policy if exists "closed tags hide posts" on public.posts;
create policy "closed tags hide posts" on public.posts as restrictive for select using (thread_id is null or public.thread_open_to(thread_id));
drop policy if exists "closed tags guard posts" on public.posts;
create policy "closed tags guard posts" on public.posts as restrictive for insert with check (thread_id is null or public.thread_open_to(thread_id));
drop policy if exists "closed tags hide notes" on public.notifications;
create policy "closed tags hide notes" on public.notifications as restrictive for select using (
  coalesce(target->>'t', '') !~ '^[0-9a-f-]{36}$' or public.thread_open_to((target->>'t')::uuid));
drop policy if exists "notes of unseen spaces are hidden" on public.notifications;
drop policy if exists "members read tags" on public.categories;
create policy "members read tags" on public.categories for select using (
  public.is_member() and (not restricted or public.is_admin()
    or exists (select 1 from public.tag_access a where a.tag = categories.name and a.member_id = auth.uid())));
drop policy if exists "see own spaces" on public.spaces;
create policy "see own spaces" on public.spaces for select
  using (public.can_see_space(id) or (owner = auth.uid() and deleted_at is null));
drop policy if exists "reads of unseen chats are hidden" on public.reads;
drop policy if exists "circle owner removes members" on public.space_members;
revoke delete on public.space_members from authenticated;

-- the triggers of update 57
drop trigger if exists guard_space_marks on public.spaces;
drop trigger if exists circle_sync_space on public.spaces;
drop trigger if exists space_member_gate on public.space_members;
drop trigger if exists circle_sync_members on public.space_members;
drop trigger if exists guard_married_copy on public.posts;

-- the functions, as before
create or replace function public.tags_open_to(t text[], m uuid default null) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select p.is_admin from profiles p where p.id = coalesce(m, auth.uid())), false)
    or not exists (
      select 1 from categories c
      where c.restricted and c.name = any(coalesce(t, '{}'::text[]))
        and not exists (select 1 from tag_access a where a.tag = c.name and a.member_id = coalesce(m, auth.uid())));
$$;

create or replace function public.thread_open_to(tid uuid, m uuid default null) returns boolean
language sql stable security definer set search_path = public as $$
  select public.tags_open_to((select th.tags from threads th where th.id = tid), m);
$$;

revoke all on function public.tags_open_to(text[], uuid), public.thread_open_to(uuid, uuid) from public, anon;
grant execute on function public.tags_open_to(text[], uuid), public.thread_open_to(uuid, uuid) to authenticated;

create or replace function public.can_see_space(s uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_member() and exists (
    select 1 from spaces sp
    where sp.id = s and sp.deleted_at is null and (
      sp.is_public
      or exists (select 1 from space_members m where m.space_id = sp.id and m.member_id = auth.uid())
      or (sp.fixed and exists (select 1 from profiles p where p.id = auth.uid() and p.is_inner))
    ));
$$;

create or replace function public.member_sees_space(m uuid, s uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from spaces sp where sp.id = s and (
    sp.is_public
    or exists (select 1 from space_members x where x.space_id = sp.id and x.member_id = m)
    or (sp.fixed and exists (select 1 from profiles p where p.id = m and p.is_inner))));
$$;

create or replace function public.bridge_sees(m uuid, s uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from spaces sp where sp.id = s and sp.deleted_at is null and (
    sp.is_public
    or exists (select 1 from space_members sm where sm.space_id = sp.id and sm.member_id = m)
    or (sp.fixed and exists (select 1 from profiles p where p.id = m and p.is_inner))));
$$;

create or replace function public.note_visible_to(m uuid, target jsonb) returns boolean
language sql stable security definer set search_path = public as $$
  select (case
    when coalesce(target->>'ev', '') ~ '^[0-9a-f-]{36}$' then exists (
      select 1 from events ev where ev.id = (target->>'ev')::uuid
        and (ev.invited is null or ev.created_by = m or m = any(ev.invited)))
    when coalesce(target->>'s', '') ~ '^[0-9a-f-]{36}$' then exists (
      select 1 from spaces sp where sp.id = (target->>'s')::uuid and (
        sp.is_public
        or exists (select 1 from space_members sm where sm.space_id = sp.id and sm.member_id = m)
        or (sp.fixed and exists (select 1 from profiles p where p.id = m and p.is_inner))))
    else false end) and not public.note_hidden(target)
    and (coalesce(target->>'t', '') !~ '^[0-9a-f-]{36}$' or public.thread_open_to((target->>'t')::uuid, m));
$$;

create or replace function public.note_send(recipient uuid, kind_ text, words text, tgt jsonb) returns void
language sql security definer set search_path = public as $$
  insert into notifications (to_member, kind, text, target, from_member)
  select recipient, kind_, words, jsonb_strip_nulls(tgt), auth.uid()
  where recipient is not null and exists (select 1 from profiles p where p.id = recipient);
$$;

create or replace function public.notes_on_space_member() returns trigger
language plpgsql security definer set search_path = public as $$
declare who text; sp record;
begin
  if auth.uid() is null or new.member_id = auth.uid() then return new; end if;
  select name into who from profiles where id = auth.uid();
  select id, kind, name into sp from spaces where id = new.space_id;
  -- a private chat with no name is opened just by clicking on a member, often with nothing said yet: it does not announce itself
  if sp.kind <> 'forum' and coalesce(sp.name, '') = '' then return new; end if;
  who := coalesce(who, 'מישהו');
  perform public.note_send(new.member_id, 'invite',
    case when sp.kind = 'forum' then who || ' הזמין אותך לפורום ״' || coalesce(sp.name, '') || '״'
         else who || ' הזמין אותך לקבוצה ״' || sp.name || '״' end,
    jsonb_build_object('s', sp.id));
  return new;
end $$;

create or replace function public.guard_thread() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_admin() then return new; end if;
  if new.author is distinct from old.author then
    raise exception 'רק כותב השרשור או ההנהלה יכולים לשנות את זה';
  end if;
  if current_setting('ladaat.counting_view', true) is distinct from 'yes' then new.views := old.views; end if;
  new.space_id := old.space_id;
  new.pinned := old.pinned;
  if old.author is distinct from auth.uid() then
    new.title := old.title;
    new.abstract := old.abstract;
    new.kind := old.kind;
    new.flavor := old.flavor;
    new.flavors := old.flavors;
    new.created_at := old.created_at;
    new.tags := coalesce(old.tags, '{}') || coalesce((
      select array_agg(g) from unnest(new.tags) g
      where g <> all (coalesce(old.tags, '{}'))
        and not exists (select 1 from categories c where c.name = g and c.restricted)), '{}');
  else
    new.tags := coalesce(new.tags, '{}') || coalesce((
      select array_agg(g) from unnest(old.tags) g
      where g <> all (coalesce(new.tags, '{}'))
        and exists (select 1 from categories c where c.name = g and c.restricted)), '{}');
  end if;
  return new;
end $$;

create or replace function public.delete_own_space(s uuid) returns void
language plpgsql security definer set search_path = public as $$
declare sp spaces;
begin
  select * into sp from spaces where id = s and deleted_at is null;
  if not found or sp.owner is distinct from auth.uid() or sp.is_public or sp.fixed or sp.kind <> 'forum' then raise exception 'אפשר למחוק רק פורום פרטי שפתחתם'; end if;
  if exists (select 1 from posts p where p.space_id = s and not p.deleted and p.author is distinct from auth.uid() and not (p.by_ai and p.asked_by = auth.uid())) then
    raise exception 'אי אפשר למחוק פורום שכבר כתבו בו';
  end if;
  update spaces set deleted_at = now(), deleted_by = auth.uid() where id = s;
end $$;

create or replace function public.glance_stats() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare out jsonb := '{}'::jsonb; per text; since timestamptz; r jsonb;
begin
  if not public.is_member() then raise exception 'רק חברי בית המדרש'; end if;
  foreach per in array array['week', 'month', 'all'] loop
    since := case per when 'week' then now() - interval '7 days' when 'month' then now() - interval '30 days' else '-infinity'::timestamptz end;
    with lp as (
      select p.id, p.author, p.reply_to, p.mentions, p.created_at, p.thread_id
      from posts p
      join spaces s on s.id = p.space_id and s.deleted_at is null and s.is_public and not s.fixed
      join profiles pr on pr.id = p.author and not pr.no_rank
      left join threads t on t.id = p.thread_id
      where not p.deleted and p.hidden_at is null and not p.by_ai and p.author is not null
        and (p.thread_id is null or t.deleted_at is null)
        and p.created_at >= since
    ),
    days as (select distinct author, (created_at at time zone 'Asia/Jerusalem')::date as d from lp),
    runs as (select author, d, d - (row_number() over (partition by author order by d))::int as grp from days),
    best as (select author, max(n) as n from (select author, count(*) as n from runs group by author, grp) q group by author),
    likes as (
      select lp.author, count(*) as n from reactions rx join lp on lp.id = rx.post_id
      where rx.member_id <> lp.author group by lp.author
    ),
    given as (
      select rx.member_id as author, count(*) as n from reactions rx join lp on lp.id = rx.post_id
      join profiles gp on gp.id = rx.member_id and not gp.no_rank
      where rx.member_id <> lp.author group by rx.member_id
    ),
    answers as (
      select c.author, count(*) as n from lp c join posts par on par.id = c.reply_to
      where par.author is not null and par.author <> c.author group by c.author
    ),
    tagged as (
      select u.m as member, count(*) as n from lp cross join lateral unnest(lp.mentions) as u(m)
      join profiles pm on pm.id = u.m and not pm.no_rank
      where u.m <> lp.author group by u.m
    )
    select jsonb_build_object(
      'posts',   coalesce((select jsonb_object_agg(author::text, n) from (select author, count(*) as n from lp group by author) x), '{}'::jsonb),
      'likes',   coalesce((select jsonb_object_agg(author::text, n) from likes), '{}'::jsonb),
      'given',   coalesce((select jsonb_object_agg(author::text, n) from given), '{}'::jsonb),
      'answers', coalesce((select jsonb_object_agg(author::text, n) from answers), '{}'::jsonb),
      'tagged',  coalesce((select jsonb_object_agg(member::text, n) from tagged), '{}'::jsonb),
      'streak',  coalesce((select jsonb_object_agg(author::text, n) from best), '{}'::jsonb),
      'totals',  jsonb_build_object(
        'posts',   (select count(*) from lp),
        'writers', (select count(distinct author) from lp),
        'marks',   (select coalesce(sum(n), 0) from likes),
        'threads', (select count(*) from threads t join spaces s on s.id = t.space_id and s.deleted_at is null and s.is_public and not s.fixed
                    where t.deleted_at is null and t.created_at >= since))
    ) into r;
    out := out || jsonb_build_object(per, r);
  end loop;
  return out;
end $$;


drop function if exists public.sees_tags(text[]);
drop function if exists public.sees_thread(uuid);
drop function if exists public.marks_ok(boolean);
drop function if exists public.space_peers();
drop function if exists public.guard_space_marks();
drop function if exists public.circle_sync_space();
drop function if exists public.space_member_gate();
drop function if exists public.circle_sync_members();
drop function if exists public.guard_married_copy();
drop function if exists public.married_place(uuid, uuid);
drop function if exists public.tags_married(text[]);
drop function if exists public.admin_marital_list();
drop function if exists public.admin_marital_set(uuid, boolean);
drop function if exists public.married_ok(uuid);

-- the data of update 57
delete from public.categories where name = 'לנשואים' and married_only;
drop index if exists public.spaces_circle;
alter table public.spaces drop column if exists circle;
alter table public.spaces drop column if exists married_only;
alter table public.categories drop column if exists married_only;
drop table if exists public.member_marital;

select 'update 57 undone' as status;
