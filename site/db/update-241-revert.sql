-- update-241-revert: notes_on_margin_reply חוזרת לגרסה של update-231 (הודעה רק לכותב ההערה, על התגובה הראשונה, בלי תיוג)

create or replace function public.notes_on_margin_reply() returns trigger
language plpgsql security definer set search_path = public as $$
declare mn record; po record; who text; th_title text;
begin
  if auth.uid() is null then return new; end if;
  select n.id, n.author, n.post_id into mn from margin_notes n where n.id = new.note_id;
  if mn.id is null or mn.author = new.author then return new; end if;
  -- only the first reply on the note (the next ones are seen in the thread itself)
  if exists (select 1 from margin_note_replies r where r.note_id = new.note_id and r.id <> new.id) then return new; end if;
  select p.id, p.space_id, p.thread_id into po from posts p where p.id = mn.post_id;
  if po.id is null then return new; end if;
  select name into who from profiles where id = new.author;
  if po.thread_id is not null then select title into th_title from threads where id = po.thread_id; end if;
  perform public.note_send(mn.author, 'reply',
    coalesce(who, 'מישהו') || ' הגיב על ההערה שלך בשוליים' || case when th_title is not null then ' בדיון "' || public.note_plain(th_title, 80) || '"' else '' end
      || ': «' || public.note_plain(new.text, 60) || '»',
    jsonb_build_object('s', po.space_id, 't', po.thread_id, 'p', po.id));
  return new;
end $$;
revoke execute on function public.notes_on_margin_reply() from public, anon, authenticated;
