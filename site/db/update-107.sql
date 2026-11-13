-- לדעת · update 107: a report to the management that was handled tells its writer (Moshe, 13.11.2026)
-- When a contact turns to status 'done' (the "סימון כטופלה" button, or a worker's `update contacts set status='done' where id=...`),
-- its writer gets one quiet bell notice: "הדיווח שלך טופל: <its first words>". The notice points to the report itself (target.ct), which
-- the page opens in "פנייה להנהלה"; it has no place (target.s), so the mail of updates does not send it (note_visible_to): bell only.
-- handled_at is filled when it was left empty. No notice when the writer marks their own report, or when it was already done.
-- Safe to run again. Revert: update-107-revert.sql.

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
revoke all on function public.contact_done_note() from public, anon, authenticated;
drop trigger if exists contact_done_note on public.contacts;
create trigger contact_done_note before update of status on public.contacts for each row execute function public.contact_done_note();
