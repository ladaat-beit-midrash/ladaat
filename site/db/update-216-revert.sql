-- update-216-revert: חזרה לגרסה של update-122 (תיוג בלבד, בלי הודעה לכותב ההודעה)
create or replace function public.notes_on_margin_note() returns trigger
language plpgsql security definer set search_path = public as $$
declare who text; po record; th_title text; flat text; m record; n int := 0;
begin
  if auth.uid() is null or position('@' in new.text) = 0 then return new; end if;
  select p.id, p.space_id, p.thread_id into po from posts p where p.id = new.post_id;
  if po.id is null then return new; end if;
  select name into who from profiles where id = new.author;
  if po.thread_id is not null then select title into th_title from threads where id = po.thread_id; end if;
  flat := regexp_replace(new.text, '\s+', ' ', 'g');
  -- the longest names first, so "@משה כהן" does not also tag "@משה"
  for m in select pr.id, btrim(regexp_replace(pr.name, '\s+', ' ', 'g')) nm from profiles pr
           where pr.id <> new.author and btrim(coalesce(pr.name, '')) <> '' order by length(pr.name) desc loop
    if position('@' || m.nm in flat) > 0 then
      flat := replace(flat, '@' || m.nm, '');
      perform public.note_send(m.id, 'tag',
        coalesce(who, 'מישהו') || ' תייג אותך בהערה בשוליים' || case when th_title is not null then ' בדיון "' || public.note_plain(th_title, 80) || '"' else '' end,
        jsonb_build_object('s', po.space_id, 't', po.thread_id, 'p', po.id));
      n := n + 1; exit when n >= 10;
    end if;
  end loop;
  return new;
end $$;
revoke execute on function public.notes_on_margin_note() from public, anon, authenticated;

-- 2: the removed mark's notification stays, as before
drop trigger if exists notes_on_reaction_gone on public.reactions;
drop function if exists public.notes_on_reaction_gone();
