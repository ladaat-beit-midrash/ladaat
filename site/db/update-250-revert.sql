-- ביטול update-250: הטריגר חוזר להיות כמו ב-update-249 (רק הסתרה), ו-key_pasted_note נמחקת. ההודעות שכבר נשלחו נשארות בצ'אט.
create or replace function public.hide_ai_keys_row() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.text ~ '(AIza|AQ\.)' then new.text := public.hide_ai_keys(new.text); end if;
  return new;
end $$;
revoke execute on function public.hide_ai_keys_row() from public, anon, authenticated;
drop function if exists public.key_pasted_note(uuid, text);
select 'עדכון 250 בוטל' as status;
