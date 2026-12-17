-- ============================================================================
-- לדעת · update 277: פורומים וצ'אטים פרטיים בתוך קבוצה (״החבר'ה שלי״)  (משה, 17.12.2026)
--
-- ״אמור להיות קבוצות פרטיות, שבתוך כל קבוצה ניתן לפתוח פורומים פרטיים או צ'אטים פרטיים.״
--
-- המבנה הקיים (update 57): קבוצה = פורום וצ'אט באותו שם, spaces.circle = מזהה הפורום, והמסד מסנכרן ביניהם חברים ושם.
-- השינוי הקטן: עמודה אחת, spaces.circle_sub. מקום עם circle_sub שייך לאותה קבוצה (אותו spaces.circle), אבל:
--   • החברים שלו משלו: מי שאינו בו לא רואה אותו, גם אם הוא בקבוצה (can_see_space לפי space_members, כמו תמיד);
--   • השם, המחיקה והחברים לא מסונכרנים עם הפורום והצ'אט של הקבוצה (חוץ מהכללים למטה);
--   • רק בעל הקבוצה (או ההנהלה) פותח מקום כזה, ורק לחברי הקבוצה (חבר שאינו בקבוצה לא נכנס אליו).
-- כללים נוספים:
--   • מחיקת הקבוצה מוחקת גם את המקומות שבתוכה; הוצאת חבר מהקבוצה מוציאה אותו גם מהם.
--   • move_space_to_circle(s, c): מעביר פורום פרטי קיים לתוך קבוצה (לבעלים של שניהם, או להנהלה), רק אם כל חבריו כבר בקבוצה.
--   • מקום שבתוך קבוצה לא נכנס לתקצירי ה-AI ולסיכומים, כמו הקבוצה (circle is not null).
-- דורש update 57 ו-59. ביטול: update-277-revert.sql (המקומות שבתוך קבוצות חוזרים להיות פורומים וצ'אטים פרטיים רגילים).
-- ============================================================================

alter table public.spaces add column if not exists circle_sub boolean not null default false;

-- 1. opening a place inside a group: only the group's owner, only inside a real group (update 57/59 plus the sub rule) ---------
create or replace function public.guard_space_marks() returns trigger
language plpgsql security definer set search_path = public as $$
declare forum spaces;
begin
  if tg_op = 'INSERT' then
    if auth.uid() is null or public.is_admin() then return new; end if;
    if new.married_only and not public.married_ok(auth.uid()) then new.married_only := false; end if;
    if new.circle is not null and new.circle <> new.id then
      select * into forum from spaces where id = new.circle;
      if new.circle_sub then
        -- a place inside a group: the group must be a real one (its forum), still open, and the opener its owner
        if not found or forum.deleted_at is not null or forum.circle is distinct from forum.id or forum.circle_sub
           or forum.owner is distinct from new.owner or new.owner is distinct from auth.uid() or new.is_public then
          new.circle := null; new.circle_sub := false;
        elsif forum.married_only and public.married_ok(auth.uid()) then new.married_only := true;
        end if;
      elsif found and (forum.owner is distinct from new.owner or forum.circle is distinct from forum.id) then new.circle := null;
      elsif found and forum.married_only and public.married_ok(auth.uid()) then new.married_only := true;
      end if;
    else
      new.circle_sub := false;
    end if;
    return new;
  end if;
  if auth.uid() is not null and not public.is_admin() then
    -- only move_space_to_circle moves a place into a group
    if current_setting('ladaat.circle_move', true) is distinct from 'yes' then
      new.circle := old.circle;
      new.circle_sub := old.circle_sub;
    end if;
    new.married_only := old.married_only;   -- the mark is set when the place is opened, and only the management changes it later
    return new;
  end if;
  if new.married_only and not old.married_only and public.married_blocked_space(new.id) then
    raise exception 'אי אפשר לסמן את המקום לנשואים: יש בו חברים שאינם מסומנים כנשואים';
  end if;
  return new;
end $$;
revoke execute on function public.guard_space_marks() from public, anon;

-- 2. a place inside a group is not kept in step with the group's forum and chat -------------------------------------------
create or replace function public.circle_sync_space() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.circle is null or new.circle_sub then return new; end if;
  update spaces s set name = new.name, married_only = new.married_only, deleted_at = new.deleted_at, deleted_by = new.deleted_by
   where s.circle = new.circle and s.id <> new.id and not s.circle_sub and s.owner is not distinct from new.owner
     and (s.name is distinct from new.name or s.married_only is distinct from new.married_only or s.deleted_at is distinct from new.deleted_at);
  -- deleting the group deletes what is inside it
  if new.deleted_at is not null and old.deleted_at is null then
    update spaces s set deleted_at = new.deleted_at, deleted_by = new.deleted_by
     where s.circle = new.circle and s.circle_sub and s.deleted_at is null;
  end if;
  return new;
end $$;
revoke execute on function public.circle_sync_space() from public, anon;

create or replace function public.circle_sync_members() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into space_members (space_id, member_id)
      select s2.id, new.member_id from spaces s1 join spaces s2 on s2.circle = s1.circle and s2.id <> s1.id and s2.owner is not distinct from s1.owner
       where s1.id = new.space_id and s1.circle is not null and not s1.circle_sub and not s2.circle_sub and s2.deleted_at is null
    on conflict do nothing;
    return new;
  end if;
  delete from space_members m using spaces s1, spaces s2
   where s1.id = old.space_id and s1.circle is not null and not s1.circle_sub and s2.circle = s1.circle and s2.id <> s1.id
     and (s2.circle_sub or s2.owner is not distinct from s1.owner)   -- a member taken out of the group leaves its places too
     and m.space_id = s2.id and m.member_id = old.member_id;
  return old;
end $$;
revoke execute on function public.circle_sync_members() from public, anon;

-- a place inside a group takes only members of the group (quietly: the row is not written)
create or replace function public.circle_sub_member_gate() returns trigger
language plpgsql security definer set search_path = public as $$
declare sp spaces;
begin
  select * into sp from spaces where id = new.space_id;
  if found and sp.circle_sub and not exists (select 1 from space_members x where x.space_id = sp.circle and x.member_id = new.member_id) then
    return null;
  end if;
  return new;
end $$;
revoke execute on function public.circle_sub_member_gate() from public, anon;
drop trigger if exists circle_sub_member_gate on public.space_members;
create trigger circle_sub_member_gate before insert on public.space_members for each row execute function public.circle_sub_member_gate();

-- privacy: the note goes only to the member just added to space_members of that place (so the place is open to him), and the gate
--   above (circle_sub_member_gate) lets in only members of the group: the two names in it are of places he is in. No other text.
-- privacy-test: site/tools/tests/privacy-leaks.js, the group with a forum and a chat inside that the single test member is not in (this commit)
-- 3. the invitation says what it is: a place inside a group is not "the group" ----------------------------------------------
create or replace function public.notes_on_space_member() returns trigger
language plpgsql security definer set search_path = public as $$
declare who text; sp record; gname text;
begin
  if auth.uid() is null or new.member_id = auth.uid() then return new; end if;
  select name into who from profiles where id = auth.uid();
  select id, kind, name, circle, circle_sub into sp from spaces where id = new.space_id;
  who := coalesce(who, 'מישהו');
  if sp.circle is not null and sp.circle_sub then
    select name into gname from spaces where id = sp.circle;
    perform public.note_send(new.member_id, 'invite',
      who || ' הזמין אותך ' || case when sp.kind = 'forum' then 'לפורום ״' else 'לצ''אט ״' end || coalesce(sp.name, '') || '״ בקבוצה ״' || coalesce(gname, '') || '״',
      jsonb_build_object('s', sp.id));
    return new;
  end if;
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
revoke execute on function public.notes_on_space_member() from public, anon;

-- 4. deleting: a place inside a group by itself, while nobody else has written in it ----------------------------------------
create or replace function public.delete_own_space(s uuid) returns void
language plpgsql security definer set search_path = public as $$
declare sp spaces;
begin
  select * into sp from spaces where id = s and deleted_at is null;
  if not found or sp.owner is distinct from auth.uid() or sp.is_public or sp.fixed or (sp.kind <> 'forum' and sp.circle is null) then
    raise exception 'אפשר למחוק רק פורום פרטי שפתחתם';
  end if;
  if exists (select 1 from posts p where not p.deleted and p.author is distinct from auth.uid() and not (p.by_ai and p.asked_by = auth.uid())
               and (p.space_id = s or (sp.circle is not null and not sp.circle_sub
                    and p.space_id in (select x.id from spaces x where x.circle = sp.circle and x.owner = sp.owner)))) then
    raise exception 'אי אפשר למחוק פורום שכבר כתבו בו';
  end if;
  update spaces set deleted_at = now(), deleted_by = auth.uid() where id = s;   -- the circle's other space follows (circle_sync_space)
end $$;
revoke all on function public.delete_own_space(uuid) from public, anon;
grant execute on function public.delete_own_space(uuid) to authenticated;

-- 5. moving a private forum that already exists into a group ------------------------------------------------------------------
-- the forum's owner, when he owns the group too; or the management. Every member of the forum must already be in the group
-- (nobody is added to the group by this: the group's own forum and chat stay as closed as they were). Who sees the forum does not change.
create or replace function public.move_space_to_circle(s uuid, c uuid) returns void
language plpgsql security definer set search_path = public as $$
declare sp spaces; g spaces;
begin
  select * into sp from spaces where id = s and deleted_at is null;
  select * into g from spaces where id = c and deleted_at is null;
  if sp.id is null or g.id is null then raise exception 'לא נמצא'; end if;
  if not ((sp.owner = auth.uid() and g.owner = auth.uid())
          or (public.is_admin() and public.can_see_space(s) and public.can_see_space(c))) then
    raise exception 'רק בעל הפורום והקבוצה, או ההנהלה, יכולים להעביר פורום לקבוצה';
  end if;
  if g.kind <> 'forum' or g.circle is distinct from g.id or g.circle_sub or g.is_public then raise exception 'זו לא קבוצה'; end if;
  if sp.kind <> 'forum' or sp.is_public or sp.fixed or sp.circle is not null then raise exception 'אפשר להעביר לקבוצה רק פורום פרטי שאינו כבר בקבוצה'; end if;
  if g.married_only and not sp.married_only then raise exception 'אי אפשר להעביר פורום רגיל לקבוצה שמסומנת לנשואים'; end if;
  if exists (select 1 from space_members m where m.space_id = s
               and not exists (select 1 from space_members x where x.space_id = c and x.member_id = m.member_id)) then
    raise exception 'בפורום יש חברים שאינם בקבוצה. צרפו אותם לקבוצה, ואז העבירו';
  end if;
  perform set_config('ladaat.circle_move', 'yes', true);
  update spaces set circle = c, circle_sub = true where id = s;
end $$;
revoke all on function public.move_space_to_circle(uuid, uuid) from public, anon;
grant execute on function public.move_space_to_circle(uuid, uuid) to authenticated;

select 'update 277 installed' as status;
