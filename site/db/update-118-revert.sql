-- לדעת · undo update 118: notes_on_post back to update-54's words for every follower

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
select 'עדכון 118 בוטל' as status;
