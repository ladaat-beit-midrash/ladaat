-- ביטול update-277: המקומות שבתוך קבוצות חוזרים להיות פורומים וצ'אטים פרטיים רגילים (הם נשארים עם אותם חברים), והפונקציות חוזרות לגרסאות של update-57 ו-59.
drop function if exists public.move_space_to_circle(uuid, uuid);
drop trigger if exists circle_sub_member_gate on public.space_members;
drop function if exists public.circle_sub_member_gate();
update public.spaces set circle = null where circle_sub;
create or replace function public.guard_space_marks() returns trigger
language plpgsql security definer set search_path = public as $$
declare forum spaces;
begin
  if tg_op = 'INSERT' then
    if auth.uid() is null or public.is_admin() then return new; end if;
    if new.married_only and not public.married_ok(auth.uid()) then new.married_only := false; end if;
    if new.circle is not null and new.circle <> new.id then
      select * into forum from spaces where id = new.circle;
      if found and (forum.owner is distinct from new.owner or forum.circle is distinct from forum.id) then new.circle := null;
      elsif found and forum.married_only and public.married_ok(auth.uid()) then new.married_only := true;
      end if;
    end if;
    return new;
  end if;
  if auth.uid() is not null and not public.is_admin() then
    new.circle := old.circle;
    new.married_only := old.married_only;   -- the mark is set when the place is opened, and only the management changes it later
    return new;
  end if;
  if new.married_only and not old.married_only and public.married_blocked_space(new.id) then
    raise exception 'אי אפשר לסמן את המקום לנשואים: יש בו חברים שאינם מסומנים כנשואים';
  end if;
  return new;
end $$;
create or replace function public.circle_sync_space() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.circle is null then return new; end if;
  update spaces s set name = new.name, married_only = new.married_only, deleted_at = new.deleted_at, deleted_by = new.deleted_by
   where s.circle = new.circle and s.id <> new.id and s.owner is not distinct from new.owner
     and (s.name is distinct from new.name or s.married_only is distinct from new.married_only or s.deleted_at is distinct from new.deleted_at);
  return new;
end $$;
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
revoke execute on function public.guard_space_marks(), public.circle_sync_space(), public.circle_sync_members(), public.notes_on_space_member() from public, anon;
revoke all on function public.delete_own_space(uuid) from public, anon;
grant execute on function public.delete_own_space(uuid) to authenticated;
alter table public.spaces drop column if exists circle_sub;
select 'update 277 reverted' as status;
