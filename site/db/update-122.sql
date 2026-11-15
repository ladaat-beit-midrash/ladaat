-- לדעת · update 122: התראות שאומרות על מה (15.11.2026, פניות של חברים)
--  1. לייק: ההתראה אומרת איפה ההודעה, גם בצ'אט ("בקבוצה "שם"" או "בצ'אט"), ומצטטת כמה מילים ממנה (עד 40 אותיות, בלי סימני הכתיבה).
--     כותרת עם קישור מופיעה בלי סימני הקישור. ההודעה היא של מי שמקבל את ההתראה, ולכן הציטוט לא חושף לו כלום.
--  2. הערה בשוליים: חבר שתויג בה (@שם) מקבל התראת תיוג, אם הוא רואה את ההודעה (note_send בודקת את זה דרך note_visible_to).
--     עד 10 תיוגים בהערה. מי שכתב את ההערה לא מקבל התראה על עצמו.
-- אפשר להריץ פעמיים. ביטול: update-122-revert.sql

-- הטקסט בלי סימני הכתיבה, לתצוגה מקדימה קצרה (כמו plain() באתר)
create or replace function public.note_plain(t text, n int) returns text
language sql immutable set search_path = pg_catalog as $$
  select case when length(x) > n then left(x, n) || '…' else x end
  from (select btrim(regexp_replace(regexp_replace(regexp_replace(regexp_replace(coalesce(t, ''),
         '\[([^]\n]+)\]\(https?://[^\s)]+\)', '\1', 'g'),
         '\{\{([^|{}\n]+)\|[^{}\n]+\}\}', '\1', 'g'),
         '(\*\*|__|\|\||^#{1,6}\s+|^>\s?)', '', 'gn'),
         '\s+', ' ', 'g')) x) s;
$$;
revoke execute on function public.note_plain(text, int) from public, anon, authenticated;

-- 1 --------------------------------------------------------------------------------------------------------
create or replace function public.notes_on_reaction() returns trigger
language plpgsql security definer set search_path = public as $$
declare who text; po record; th_title text; label text; place text; few text;
begin
  if auth.uid() is null then return new; end if;
  select p.id, p.author, p.space_id, p.thread_id, p.text, sp.kind as space_kind, sp.name as space_name into po
    from posts p join spaces sp on sp.id = p.space_id where p.id = new.post_id;
  if po.author is null or po.author = new.member_id then return new; end if;
  select name into who from profiles where id = new.member_id;
  if po.thread_id is not null then select title into th_title from threads where id = po.thread_id; end if;
  label := case new.emoji when '👍' then 'לייק' when '💪' then 'בריונות' when '🙏' then 'יישר כח' when '💡' then 'חידוש' when '❤️' then 'מסכים'
    when '😮' then case when po.space_kind = 'chat' then 'וואו' else 'צריך עיון' end when '😊' then 'חיוך' when '😢' then 'עצוב' when '🤝' then 'ישר-כוח' else 'לייק' end;
  place := case when th_title is not null then ' בדיון "' || public.note_plain(th_title, 80) || '"'
                when po.space_kind = 'chat' and coalesce(po.space_name, '') <> '' then ' בקבוצה "' || po.space_name || '"'
                when po.space_kind = 'chat' then ' בצ''אט'
                else '' end;
  few := public.note_plain(po.text, 40);
  perform public.note_send(po.author, 'like',
    coalesce(who, 'מישהו') || ' סימן ״' || label || '״ על ההודעה שלך' || place || case when few <> '' then ': «' || few || '»' else '' end,
    jsonb_build_object('s', po.space_id, 't', po.thread_id, 'p', po.id));
  return new;
end $$;
revoke execute on function public.notes_on_reaction() from public, anon;

-- 2 --------------------------------------------------------------------------------------------------------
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
drop trigger if exists notes_on_margin_note on public.margin_notes;
create trigger notes_on_margin_note after insert on public.margin_notes for each row execute function public.notes_on_margin_note();

select 'עדכון 122 הותקן' as status;
