-- לדעת · ביטול update 122: התראת לייק כמו ב-update-54, בלי התראת תיוג בהערה בשוליים
drop trigger if exists notes_on_margin_note on public.margin_notes;
drop function if exists public.notes_on_margin_note();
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
revoke execute on function public.notes_on_reaction() from public, anon;
drop function if exists public.note_plain(text, int);
select 'עדכון 122 בוטל' as status;
