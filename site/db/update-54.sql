-- update-54: what reaches another member is written by the database, not by the sender's browser. Undo with update-54-revert.sql.
--
-- Until now each browser wrote the notifications and the view count itself. A closed tab lost them, and anyone could write any text to anyone.
--   notifications: triggers on posts, reactions, events and space_members write them, in the same wording and for the same people as the page did
--   views: only thread_viewed() may raise the count
--   posts: a message must belong to a thread of its own space
--
-- Order: run this, then deploy the site that stops writing them. Then, a day later, update-55.sql closes direct writing.
-- A tab left open from before writes its own notifications until it reloads, so for those few minutes a member may get one twice.
-- Each trigger works only for a signed-in member (auth.uid()): the server's own writes, like the mail bridge's, already notify in their own way.

create or replace function public.member_sees_space(m uuid, s uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from spaces sp where sp.id = s and (
    sp.is_public
    or exists (select 1 from space_members x where x.space_id = sp.id and x.member_id = m)
    or (sp.fixed and exists (select 1 from profiles p where p.id = m and p.is_inner))));
$$;
revoke execute on function public.member_sees_space(uuid, uuid) from public, anon, authenticated;

-- the same words as the page's "בדיון" / "בשם המקום" / the fallback for a private chat
create or replace function public.note_place(thread_title text, space_name text, fallback text) returns text
language sql immutable set search_path = pg_catalog as $$
  select case when thread_title is not null then 'בדיון "' || thread_title || '"'
              when coalesce(space_name, '') <> '' then 'ב' || space_name
              else fallback end;
$$;
revoke execute on function public.note_place(text, text, text) from public, anon, authenticated;

create or replace function public.note_send(recipient uuid, kind_ text, words text, tgt jsonb) returns void
language sql security definer set search_path = public as $$
  insert into notifications (to_member, kind, text, target, from_member)
  select recipient, kind_, words, jsonb_strip_nulls(tgt), auth.uid()
  where recipient is not null and exists (select 1 from profiles p where p.id = recipient);
$$;
revoke execute on function public.note_send(uuid, text, text, jsonb) from public, anon, authenticated;

create or replace function public.notes_on_post() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  who text; th_title text; sp_name text; tgt jsonb; parent uuid; source uuid; first_post boolean; m uuid;
begin
  if auth.uid() is null or new.author is null then return new; end if;
  select name into who from profiles where id = new.author;
  who := coalesce(who, 'מישהו');
  select name into sp_name from spaces where id = new.space_id;
  if new.thread_id is not null then select title into th_title from threads where id = new.thread_id; end if;
  tgt := jsonb_build_object('s', new.space_id, 't', new.thread_id, 'p', new.id);

  -- tagged: on a new message, or a name added in an edit; a member who turned tags off hears nothing
  foreach m in array coalesce(new.mentions, '{}') loop
    if m is distinct from new.author
       and (tg_op = 'INSERT' or not (m = any (coalesce(old.mentions, '{}'))))
       and public.member_sees_space(m, new.space_id)
       and exists (select 1 from profiles p where p.id = m and coalesce(p.prefs->>'tagMail', 'true') <> 'false') then
      perform public.note_send(m, 'tag', who || ' תייג אותך ' || public.note_place(th_title, sp_name, 'בשיחה פרטית'), tgt);
    end if;
  end loop;
  if tg_op <> 'INSERT' then return new; end if;

  -- answered: the author of the message this one replies to
  if new.reply_to is not null then
    select author into parent from posts where id = new.reply_to;
    if parent is distinct from new.author and public.member_sees_space(parent, new.space_id) then
      perform public.note_send(parent, 'reply', who || ' הגיב להודעה שלך ' || public.note_place(th_title, sp_name, 'בצ''אט'), tgt);
    end if;
  end if;

  if new.thread_id is null then return new; end if;
  first_post := not exists (select 1 from posts p where p.thread_id = new.thread_id and p.id <> new.id);

  -- a reply opened as a new discussion: the one who wrote the reply is told. The author comes from the quoted message itself, not from what the sender wrote
  if first_post then
    if new.quote ? 'p' and coalesce(new.quote->>'t', '') <> new.thread_id::text and new.quote->>'p' ~ '^[0-9a-f-]{36}$' then
      select author into source from posts where id = (new.quote->>'p')::uuid;
      if source is distinct from new.author and public.member_sees_space(source, new.space_id) then
        perform public.note_send(source, 'reply', who || ' פתח את תגובתך כנושא חדש: "' || th_title || '"', tgt);
      end if;
    end if;
    return new;
  end if;

  -- followers of the discussion, and those who follow all discussions (unless they muted this one); not those already told above
  perform public.note_send(u.id, 'follow', who || ' כתב בדיון שאתה עוקב אחריו: "' || th_title || '"', tgt)
  from profiles u
  where u.id is distinct from new.author
    and u.id is distinct from parent
    and not (u.id = any (coalesce(new.mentions, '{}')))
    and public.member_sees_space(u.id, new.space_id)
    and (exists (select 1 from follows f where f.member_id = u.id and f.thread_id = new.thread_id and f.following)
      or (coalesce(u.prefs->>'followAll', 'false') = 'true'
          and not exists (select 1 from follows f where f.member_id = u.id and f.thread_id = new.thread_id and not f.following)));
  return new;
end $$;
drop trigger if exists notes_on_post on public.posts;
create trigger notes_on_post after insert or update of mentions on public.posts for each row execute function public.notes_on_post();

create or replace function public.notes_on_reaction() returns trigger
language plpgsql security definer set search_path = public as $$
declare who text; po record; th_title text; label text;
begin
  if auth.uid() is null then return new; end if;
  select p.id, p.author, p.space_id, p.thread_id, sp.kind as space_kind into po from posts p join spaces sp on sp.id = p.space_id where p.id = new.post_id;
  if po.author is null or po.author = new.member_id then return new; end if;
  select name into who from profiles where id = new.member_id;
  if po.thread_id is not null then select title into th_title from threads where id = po.thread_id; end if;
  label := case new.emoji when '👍' then 'לייק' when '💪' then 'בריונות' when '🙏' then 'יישר כח' when '💡' then 'חידוש' when '❤️' then 'מסכים'
    when '😮' then case when po.space_kind = 'chat' then 'וואו' else 'צריך עיון' end when '😊' then 'חיוך' when '😢' then 'עצוב' when '🤝' then 'ישר-כוח' else 'לייק' end;
  perform public.note_send(po.author, 'like',
    coalesce(who, 'מישהו') || ' סימן ״' || label || '״ על ההודעה שלך' || case when th_title is not null then ' בדיון "' || th_title || '"' else '' end,
    jsonb_build_object('s', po.space_id, 't', po.thread_id, 'p', po.id));
  return new;
end $$;
drop trigger if exists notes_on_reaction on public.reactions;
create trigger notes_on_reaction after insert on public.reactions for each row execute function public.notes_on_reaction();

create or replace function public.notes_on_event() returns trigger
language plpgsql security definer set search_path = public as $$
declare who text;
begin
  if auth.uid() is null then return new; end if;
  select name into who from profiles where id = new.created_by;
  perform public.note_send(u.id, 'event', coalesce(who, 'מישהו') || ' הזמין אותך למפגש "' || new.title || '"', jsonb_build_object('ev', new.id))
  from profiles u
  where u.id is distinct from new.created_by and (new.invited is null or cardinality(new.invited) = 0 or u.id = any (new.invited));
  return new;
end $$;
drop trigger if exists notes_on_event on public.events;
create trigger notes_on_event after insert on public.events for each row execute function public.notes_on_event();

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
drop trigger if exists notes_on_space_member on public.space_members;
create trigger notes_on_space_member after insert on public.space_members for each row execute function public.notes_on_space_member();

-- a private chat opened from the "שיחה חדשה" window announces itself; one opened by clicking a member's name does not, so the page asks for it.
-- The wording is fixed here, only the chat's owner may ask, and each participant hears it once however often it is asked
create or replace function public.chat_opened(s uuid) returns void
language plpgsql security definer set search_path = public as $$
declare who text;
begin
  if not exists (select 1 from spaces sp where sp.id = s and sp.owner = auth.uid() and sp.kind = 'chat' and coalesce(sp.name, '') = '') then return; end if;
  select name into who from profiles where id = auth.uid();
  perform public.note_send(m.member_id, 'invite', coalesce(who, 'מישהו') || ' פתח איתך צ''אט פרטי', jsonb_build_object('s', s))
  from space_members m
  where m.space_id = s and m.member_id <> auth.uid()
    and not exists (select 1 from notifications n where n.to_member = m.member_id and n.kind = 'invite' and n.target->>'s' = s::text);
end $$;
revoke execute on function public.chat_opened(uuid) from public, anon;
grant execute on function public.chat_opened(uuid) to authenticated;

-- the view count goes up only through this function, one at a time, so a page's old copy of the number can no longer overwrite it
create or replace function public.thread_viewed(t uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from threads th where th.id = t and th.deleted_at is null and public.can_see_space(th.space_id) and public.thread_open_to(th.id)) then return; end if;
  perform set_config('ladaat.counting_view', 'yes', true);
  update threads set views = views + 1 where id = t;
  perform set_config('ladaat.counting_view', '', true);
end $$;
revoke execute on function public.thread_viewed(uuid) from public, anon;
grant execute on function public.thread_viewed(uuid) to authenticated;

-- as in update-53, and the count is now only the function's to change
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

-- a message belongs to a thread of its own space; checks new and changed messages only, on every path including the server's.
-- Runs as the owner: a member's view hides removed and closed threads, and that must not look like a wrong space when an old message is saved
create or replace function public.post_in_its_space() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.thread_id is not null and not exists (select 1 from threads t where t.id = new.thread_id and t.space_id = new.space_id) then
    raise exception 'הדיון לא שייך למרחב הזה';
  end if;
  return new;
end $$;
drop trigger if exists post_in_its_space on public.posts;
create trigger post_in_its_space before insert or update of thread_id, space_id on public.posts for each row execute function public.post_in_its_space();
