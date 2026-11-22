-- ביטול update-225: בלי עדכונים ושאלות בצ'אט ״עוזר AI״. פניות שחיכו לתשובת החבר חוזרות ל-'new'. ההודעות שכבר נשלחו נשארות בצ'אט.
drop trigger if exists contact_answer_catch on public.posts;
drop trigger if exists contact_ask_thin on public.contacts;
drop function if exists public.contact_answer_catch();
drop function if exists public.contact_ask_thin();
drop function if exists public.contact_reply(uuid, text);
drop function if exists public.contact_ask(uuid, text);
drop function if exists public.contact_say(uuid, text, text, uuid);
drop function if exists public.ai_room_of(uuid);
drop function if exists public.contact_words(text);
update public.contacts set status = 'new' where status = 'waiting';
alter table public.contacts drop constraint if exists contacts_status_check;
alter table public.contacts add constraint contacts_status_check check (status = any (array['new', 'done']));
drop index if exists public.contacts_asking;
alter table public.contacts drop column if exists reply, drop column if exists reply_at, drop column if exists ask, drop column if exists ask_at,
  drop column if exists ask_space, drop column if exists answer, drop column if exists answer_at, drop column if exists answer_post;
-- update-107's bell, as it was
create or replace function public.contact_done_note() returns trigger
language plpgsql security definer set search_path = public as $$
declare words text;
begin
  if new.status is distinct from 'done' or old.status is not distinct from 'done' then return new; end if;
  if new.handled_at is null then new.handled_at := now(); end if;
  if new.handled_by is null then new.handled_by := auth.uid(); end if;
  if new.created_by is not distinct from auth.uid() then return new; end if;
  words := btrim(regexp_replace(coalesce(nullif(btrim(new.subject), ''), new.text, ''), '\s+', ' ', 'g'));
  if char_length(words) > 60 then words := left(words, 60) || '…'; end if;
  insert into public.notifications (to_member, kind, text, target, from_member)
  values (new.created_by, 'admin', 'הדיווח שלך טופל: ' || words, jsonb_build_object('ct', new.id), auth.uid());
  return new;
end $$;
select 'עדכון 225 בוטל' as status;
