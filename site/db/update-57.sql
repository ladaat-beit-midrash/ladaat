-- ============================================================================
-- לדעת · update 57: "החבר'ה שלי" (a member's own circles) and content for married members only
--
-- A. Circles. A circle is a pair of private spaces, a forum and a chat, that share spaces.circle (= the forum's id)
--    and one owner. The existing private-space rules apply to both. Adding or removing a member in one adds or removes
--    them in the other; a rename, the married-only mark and a removal pass to the partner too. The owner may remove
--    members of a circle (space_members had no delete rule). Only the forum announces a new member, once.
--
-- B. Married only. member_marital holds the status the management sets. No member can read it, not even their own row:
--    the table has no rule at all, and only definer functions and the management's two functions touch it.
--    No row = single (the safe default). The management counts as married everywhere.
--    • categories.married_only marks a tag ("לנשואים", added here); spaces.married_only marks a forum, chat or circle.
--    • tags_open_to / thread_open_to / can_see_space / member_sees_space / bridge_sees / note_visible_to learn the mark,
--      so every rule and server function built on them (threads, posts, reactions, transcripts, files, notifications,
--      the e-mails of mail_claim and the bridge, polls, view counts) hides married content from a single.
--    • tags_open_to(t, m) and thread_open_to(tid, m) are closed to the browser: with another member's id they would tell
--      that member's status. The rules use the new sees_tags(t) / sees_thread(tid), which answer for the caller only.
--    • note_send() never writes a notification its recipient may not see.
--    • married content cannot be quoted or forwarded into a place a single sees.
--    • glance_stats leaves married content out for everyone.
--    • the tag and the mark are sticky: only the management removes them; a single can neither set nor see them.
--
-- Needs updates 54 and 56 (it replaces their versions of note_send, notes_on_space_member, guard_thread, glance_stats).
-- Undo: update-57-revert.sql (it drops the statuses and the marks).
-- ============================================================================

-- 1. the status ---------------------------------------------------------------
create table if not exists public.member_marital (
  member_id  uuid primary key references public.profiles(id) on delete cascade,
  married    boolean not null,
  set_by     uuid references public.profiles(id) on delete set null,
  set_at     timestamptz not null default now()
);
alter table public.member_marital enable row level security;
revoke all on public.member_marital from public, anon, authenticated;

-- may member m see married content? the management always may. For the database's own functions only.
create or replace function public.married_ok(m uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select m is not null and (coalesce((select p.is_admin from profiles p where p.id = m), false)
      or exists (select 1 from member_marital x where x.member_id = m and x.married));
$$;
revoke all on function public.married_ok(uuid) from public, anon, authenticated;

create or replace function public.admin_marital_list() returns table (member_id uuid, married boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'רק הנהלת בית המדרש'; end if;
  return query select x.member_id, x.married from member_marital x;
end $$;
-- married: true, false, or null to clear the mark
create or replace function public.admin_marital_set(member uuid, married boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'רק הנהלת בית המדרש'; end if;
  if not exists (select 1 from profiles where id = member) then raise exception 'לא נמצא'; end if;
  if married is null then delete from member_marital where member_id = member;
  else
    insert into member_marital (member_id, married, set_by) values (member, married, auth.uid())
      on conflict (member_id) do update set married = excluded.married, set_by = excluded.set_by, set_at = now();
  end if;
end $$;
revoke all on function public.admin_marital_list(), public.admin_marital_set(uuid, boolean) from public, anon;
grant execute on function public.admin_marital_list(), public.admin_marital_set(uuid, boolean) to authenticated;

-- 2. the marks ----------------------------------------------------------------
alter table public.categories add column if not exists married_only boolean not null default false;
alter table public.spaces add column if not exists married_only boolean not null default false;
alter table public.spaces add column if not exists circle uuid;
create index if not exists spaces_circle on public.spaces (circle) where circle is not null;

insert into public.categories (name, sort, married_only)
select 'לנשואים', coalesce(max(sort), 0) + 1, true from public.categories
on conflict (name) do update set married_only = true;

create or replace function public.tags_married(t text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from categories c where c.married_only and c.name = any(coalesce(t, '{}'::text[])));
$$;
create or replace function public.married_place(s uuid, t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from spaces sp where sp.id = s and sp.married_only)
      or exists (select 1 from threads th where th.id = t and public.tags_married(th.tags));
$$;
revoke all on function public.tags_married(text[]), public.married_place(uuid, uuid) from public, anon, authenticated;

-- 3. who sees what ------------------------------------------------------------
create or replace function public.tags_open_to(t text[], m uuid default null) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select p.is_admin from profiles p where p.id = coalesce(m, auth.uid())), false)
    or (not exists (
          select 1 from categories c
          where c.restricted and c.name = any(coalesce(t, '{}'::text[]))
            and not exists (select 1 from tag_access a where a.tag = c.name and a.member_id = coalesce(m, auth.uid())))
        and (not public.tags_married(t) or public.married_ok(coalesce(m, auth.uid()))));
$$;
create or replace function public.thread_open_to(tid uuid, m uuid default null) returns boolean
language sql stable security definer set search_path = public as $$
  select public.tags_open_to((select th.tags from threads th where th.id = tid), m);
$$;
-- for the caller only (the rules use these)
create or replace function public.sees_tags(t text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select public.tags_open_to(t, auth.uid());
$$;
create or replace function public.sees_thread(tid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.thread_open_to(tid, auth.uid());
$$;
revoke all on function public.tags_open_to(text[], uuid), public.thread_open_to(uuid, uuid) from public, anon, authenticated;
revoke all on function public.sees_tags(text[]), public.sees_thread(uuid) from public, anon;
grant execute on function public.sees_tags(text[]), public.sees_thread(uuid) to authenticated;

create or replace function public.can_see_space(s uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_member() and exists (
    select 1 from spaces sp
    where sp.id = s and sp.deleted_at is null
      and (not sp.married_only or public.married_ok(auth.uid()))
      and (
        sp.is_public
        or exists (select 1 from space_members m where m.space_id = sp.id and m.member_id = auth.uid())
        or (sp.fixed and exists (select 1 from profiles p where p.id = auth.uid() and p.is_inner))
      ));
$$;

create or replace function public.member_sees_space(m uuid, s uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from spaces sp where sp.id = s
    and (not sp.married_only or public.married_ok(m))
    and (
      sp.is_public
      or exists (select 1 from space_members x where x.space_id = sp.id and x.member_id = m)
      or (sp.fixed and exists (select 1 from profiles p where p.id = m and p.is_inner))));
$$;
revoke execute on function public.member_sees_space(uuid, uuid) from public, anon, authenticated;

create or replace function public.bridge_sees(m uuid, s uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from spaces sp where sp.id = s and sp.deleted_at is null
    and (not sp.married_only or public.married_ok(m))
    and (
      sp.is_public
      or exists (select 1 from space_members sm where sm.space_id = sp.id and sm.member_id = m)
      or (sp.fixed and exists (select 1 from profiles p where p.id = m and p.is_inner))));
$$;
revoke all on function public.bridge_sees(uuid, uuid) from public, anon, authenticated;

create or replace function public.note_visible_to(m uuid, target jsonb) returns boolean
language sql stable security definer set search_path = public as $$
  select (case
    when coalesce(target->>'ev', '') ~ '^[0-9a-f-]{36}$' then exists (
      select 1 from events ev where ev.id = (target->>'ev')::uuid
        and (ev.invited is null or ev.created_by = m or m = any(ev.invited)))
    when coalesce(target->>'s', '') ~ '^[0-9a-f-]{36}$' then exists (
      select 1 from spaces sp where sp.id = (target->>'s')::uuid
        and (not sp.married_only or public.married_ok(m))
        and (
          sp.is_public
          or exists (select 1 from space_members sm where sm.space_id = sp.id and sm.member_id = m)
          or (sp.fixed and exists (select 1 from profiles p where p.id = m and p.is_inner))))
    else false end) and not public.note_hidden(target)
    and (coalesce(target->>'t', '') !~ '^[0-9a-f-]{36}$' or public.thread_open_to((target->>'t')::uuid, m))
    and (coalesce(target->>'p', '') !~ '^[0-9a-f-]{36}$'
         or not exists (select 1 from posts po where po.id = (target->>'p')::uuid and not public.member_sees_space(m, po.space_id)));
$$;
revoke all on function public.note_visible_to(uuid, jsonb) from public, anon, authenticated;

-- 4. the rules ----------------------------------------------------------------
drop policy if exists "closed tags hide threads" on public.threads;
create policy "closed tags hide threads" on public.threads as restrictive for select using (public.sees_tags(tags));
drop policy if exists "closed tags guard thread writes" on public.threads;
create policy "closed tags guard thread writes" on public.threads as restrictive for insert with check (public.sees_tags(tags));
drop policy if exists "closed tags guard thread edits" on public.threads;
create policy "closed tags guard thread edits" on public.threads as restrictive for update using (public.sees_tags(tags)) with check (public.sees_tags(tags));
drop policy if exists "closed tags hide posts" on public.posts;
create policy "closed tags hide posts" on public.posts as restrictive for select using (thread_id is null or public.sees_thread(thread_id));
drop policy if exists "closed tags guard posts" on public.posts;
create policy "closed tags guard posts" on public.posts as restrictive for insert with check (thread_id is null or public.sees_thread(thread_id));
drop policy if exists "closed tags hide notes" on public.notifications;
create policy "closed tags hide notes" on public.notifications as restrictive for select using (
  coalesce(target->>'t', '') !~ '^[0-9a-f-]{36}$' or public.sees_thread((target->>'t')::uuid));
-- a notification about a space the member does not see (a married one, or one they were taken out of)
drop policy if exists "notes of unseen spaces are hidden" on public.notifications;
create policy "notes of unseen spaces are hidden" on public.notifications as restrictive for select using (
  coalesce(target->>'s', '') !~ '^[0-9a-f-]{36}$' or public.can_see_space((target->>'s')::uuid));

drop policy if exists "members read tags" on public.categories;
create policy "members read tags" on public.categories for select using (
  public.is_member()
  and (not restricted or public.is_admin()
       or exists (select 1 from public.tag_access a where a.tag = categories.name and a.member_id = auth.uid()))
  and (not married_only or public.sees_tags(array[name])));

-- the owner of a space always sees it (update 31), and a married one only while the owner may.
-- The rule must decide on the row's own values (a new space is checked before its members are written), so marks_ok
-- answers for the caller alone; it tells nothing about anyone else.
create or replace function public.marks_ok(married_only boolean) returns boolean
language sql stable security definer set search_path = public as $$
  select not coalesce(married_only, false) or public.married_ok(auth.uid());
$$;
revoke all on function public.marks_ok(boolean) from public, anon;
grant execute on function public.marks_ok(boolean) to authenticated;
drop policy if exists "see own spaces" on public.spaces;
create policy "see own spaces" on public.spaces for select
  using (public.can_see_space(id) or (owner = auth.uid() and deleted_at is null and public.marks_ok(married_only)));

-- read marks of a chat are seen only by those who see the chat
drop policy if exists "reads of unseen chats are hidden" on public.reads;
create policy "reads of unseen chats are hidden" on public.reads as restrictive for select using (
  key not like 's:%' or substr(key, 3) !~ '^[0-9a-f-]{36}$' or public.can_see_space(substr(key, 3)::uuid));

-- the owner of a circle may take a member out of it
grant delete on public.space_members to authenticated;
drop policy if exists "circle owner removes members" on public.space_members;
create policy "circle owner removes members" on public.space_members for delete using (
  exists (select 1 from public.spaces s where s.id = space_id and s.owner = auth.uid() and s.circle is not null and s.deleted_at is null));

-- 5. writing: marks only by married members, sticky, circles kept in step -------
create or replace function public.guard_space_marks() returns trigger
language plpgsql security definer set search_path = public as $$
declare forum spaces;
begin
  if auth.uid() is null or public.is_admin() then return new; end if;
  if tg_op = 'INSERT' then
    if new.married_only and not public.married_ok(auth.uid()) then new.married_only := false; end if;
    if new.circle is not null and new.circle <> new.id then
      select * into forum from spaces where id = new.circle;
      if found and (forum.owner is distinct from new.owner or forum.circle is distinct from forum.id) then new.circle := null;
      elsif found and forum.married_only and public.married_ok(auth.uid()) then new.married_only := true;
      end if;
    end if;
    return new;
  end if;
  new.circle := old.circle;
  if new.married_only and not old.married_only and not (public.married_ok(auth.uid()) and old.owner = auth.uid()) then new.married_only := false; end if;
  if old.married_only and not new.married_only then new.married_only := true; end if;
  return new;
end $$;
drop trigger if exists guard_space_marks on public.spaces;
create trigger guard_space_marks before insert or update on public.spaces for each row execute function public.guard_space_marks();

-- a rename, the married mark or a removal passes to the other space of the circle
create or replace function public.circle_sync_space() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.circle is null then return new; end if;
  update spaces s set name = new.name, married_only = new.married_only, deleted_at = new.deleted_at, deleted_by = new.deleted_by
   where s.circle = new.circle and s.id <> new.id and s.owner is not distinct from new.owner
     and (s.name is distinct from new.name or s.married_only is distinct from new.married_only or s.deleted_at is distinct from new.deleted_at);
  return new;
end $$;
drop trigger if exists circle_sync_space on public.spaces;
create trigger circle_sync_space after update of name, married_only, deleted_at on public.spaces for each row execute function public.circle_sync_space();

-- a single is never added to a married space (quietly: the row is not written)
create or replace function public.space_member_gate() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from spaces sp where sp.id = new.space_id and sp.married_only) and not public.married_ok(new.member_id) then
    return null;
  end if;
  return new;
end $$;
drop trigger if exists space_member_gate on public.space_members;
create trigger space_member_gate before insert on public.space_members for each row execute function public.space_member_gate();

create or replace function public.circle_sync_members() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into space_members (space_id, member_id)
      select s2.id, new.member_id from spaces s1 join spaces s2 on s2.circle = s1.circle and s2.id <> s1.id and s2.owner is not distinct from s1.owner
       where s1.id = new.space_id and s1.circle is not null and s2.deleted_at is null
    on conflict do nothing;
    return new;
  end if;
  delete from space_members m using spaces s1, spaces s2
   where s1.id = old.space_id and s1.circle is not null and s2.circle = s1.circle and s2.id <> s1.id and s2.owner is not distinct from s1.owner
     and m.space_id = s2.id and m.member_id = old.member_id;
  return old;
end $$;
drop trigger if exists circle_sync_members on public.space_members;
create trigger circle_sync_members after insert or delete on public.space_members for each row execute function public.circle_sync_members();

-- non-authors may still add an open tag; a closed or married tag is added or removed only by the author (adding) and the management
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
        and not exists (select 1 from categories c where c.name = g and (c.restricted or c.married_only))), '{}');
  else
    new.tags := coalesce(new.tags, '{}') || coalesce((
      select array_agg(g) from unnest(old.tags) g
      where g <> all (coalesce(new.tags, '{}'))
        and exists (select 1 from categories c where c.name = g and (c.restricted or c.married_only))), '{}');
  end if;
  return new;
end $$;

-- married content is not quoted or forwarded into a place that is not married
create or replace function public.guard_married_copy() returns trigger
language plpgsql security definer set search_path = public as $$
declare src boolean := false;
begin
  if new.quote is not null then
    if coalesce(new.quote->>'p', '') ~ '^[0-9a-f-]{36}$' then
      src := exists (select 1 from posts q where q.id = (new.quote->>'p')::uuid and public.married_place(q.space_id, q.thread_id));
    end if;
    if not src and coalesce(new.quote->>'t', '') ~ '^[0-9a-f-]{36}$' then
      src := exists (select 1 from threads th where th.id = (new.quote->>'t')::uuid and public.married_place(th.space_id, th.id));
    end if;
  end if;
  if not src and new.forwarded is not null and coalesce(new.forwarded->>'space', '') ~ '^[0-9a-f-]{36}$' then
    src := exists (select 1 from spaces sp where sp.id = (new.forwarded->>'space')::uuid and sp.married_only);
  end if;
  if src and not public.married_place(new.space_id, new.thread_id) then
    raise exception 'אי אפשר להעביר את התוכן הזה למקום הזה';
  end if;
  return new;
end $$;
drop trigger if exists guard_married_copy on public.posts;
create trigger guard_married_copy before insert or update of quote, forwarded, space_id, thread_id on public.posts for each row execute function public.guard_married_copy();

-- 6. notifications ------------------------------------------------------------
-- nothing is written for a recipient who may not see what it points to
create or replace function public.note_send(recipient uuid, kind_ text, words text, tgt jsonb) returns void
language sql security definer set search_path = public as $$
  insert into notifications (to_member, kind, text, target, from_member)
  select recipient, kind_, words, jsonb_strip_nulls(tgt), auth.uid()
  where recipient is not null and exists (select 1 from profiles p where p.id = recipient)
    and public.note_visible_to(recipient, jsonb_strip_nulls(tgt));
$$;
revoke execute on function public.note_send(uuid, text, text, jsonb) from public, anon, authenticated;

create or replace function public.notes_on_space_member() returns trigger
language plpgsql security definer set search_path = public as $$
declare who text; sp record;
begin
  if auth.uid() is null or new.member_id = auth.uid() then return new; end if;
  select name into who from profiles where id = auth.uid();
  select id, kind, name, circle into sp from spaces where id = new.space_id;
  who := coalesce(who, 'מישהו');
  -- a circle announces itself once, from its forum
  if sp.circle is not null then
    if sp.kind = 'forum' then
      perform public.note_send(new.member_id, 'invite', who || ' צירף אותך לקבוצה ״' || coalesce(sp.name, '') || '״', jsonb_build_object('s', sp.id));
    end if;
    return new;
  end if;
  -- a private chat with no name is opened just by clicking on a member, often with nothing said yet: it does not announce itself
  if sp.kind <> 'forum' and coalesce(sp.name, '') = '' then return new; end if;
  perform public.note_send(new.member_id, 'invite',
    case when sp.kind = 'forum' then who || ' הזמין אותך לפורום ״' || coalesce(sp.name, '') || '״'
         else who || ' הזמין אותך לקבוצה ״' || sp.name || '״' end,
    jsonb_build_object('s', sp.id));
  return new;
end $$;

-- 7. deleting a circle one opened, while nobody else has written in it ----------
create or replace function public.delete_own_space(s uuid) returns void
language plpgsql security definer set search_path = public as $$
declare sp spaces;
begin
  select * into sp from spaces where id = s and deleted_at is null;
  if not found or sp.owner is distinct from auth.uid() or sp.is_public or sp.fixed or (sp.kind <> 'forum' and sp.circle is null) then
    raise exception 'אפשר למחוק רק פורום פרטי שפתחתם';
  end if;
  if exists (select 1 from posts p where not p.deleted and p.author is distinct from auth.uid() and not (p.by_ai and p.asked_by = auth.uid())
               and (p.space_id = s or (sp.circle is not null and p.space_id in (select x.id from spaces x where x.circle = sp.circle and x.owner = sp.owner)))) then
    raise exception 'אי אפשר למחוק פורום שכבר כתבו בו';
  end if;
  update spaces set deleted_at = now(), deleted_by = auth.uid() where id = s;   -- the circle's other space follows (circle_sync_space)
end $$;
revoke all on function public.delete_own_space(uuid) from public, anon;
grant execute on function public.delete_own_space(uuid) to authenticated;

-- 8. who may be invited to a married space: for a married member, the married members; for anyone else, nothing
create or replace function public.space_peers() returns setof uuid
language sql stable security definer set search_path = public as $$
  select p.id from profiles p where public.married_ok(auth.uid()) and public.married_ok(p.id);
$$;
revoke all on function public.space_peers() from public, anon;
grant execute on function public.space_peers() to authenticated;

-- 9. "בית המדרש במבט": married content is not counted, for anyone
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
      join spaces s on s.id = p.space_id and s.deleted_at is null and s.is_public and not s.fixed and not s.married_only
      join profiles pr on pr.id = p.author and not pr.no_rank
      left join threads t on t.id = p.thread_id
      where not p.deleted and p.hidden_at is null and not p.by_ai and p.author is not null
        and (p.thread_id is null or (t.deleted_at is null and not public.tags_married(t.tags)))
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
        'threads', (select count(*) from threads t join spaces s on s.id = t.space_id and s.deleted_at is null and s.is_public and not s.fixed and not s.married_only
                    where t.deleted_at is null and not s.married_only and not public.tags_married(t.tags) and t.created_at >= since))
    ) into r;
    out := out || jsonb_build_object(per, r);
  end loop;
  return out;
end $$;
revoke all on function public.glance_stats() from public, anon;
grant execute on function public.glance_stats() to authenticated;

select 'update 57 installed' as status;
