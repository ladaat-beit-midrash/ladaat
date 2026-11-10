-- לדעת · update 69: דף מקורות שצמוד למפגש (events.sheet).
-- "✦ הכנת דף מקורות לסיום" שומר את הדף על המפגש עצמו, והוא מוצג בכרטיס המפגש למי שרואה את המפגש (אותה הרשאת קריאה של events).
-- רק מי שפתח את המפגש או ההנהלה קובעים או מוחקים את הדף, דרך set_event_sheet. אין מדיניות עדכון כללית על events, וכך שאר העמודות נשארות נעולות.
-- אפשר להריץ פעמיים. ביטול: update-69-revert.sql
alter table public.events add column if not exists sheet jsonb;

create or replace function public.set_event_sheet(e uuid, s jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from events ev where ev.id = e and (ev.created_by = auth.uid() or public.is_admin())) then
    raise exception 'not allowed';
  end if;
  if s is not null and (jsonb_typeof(s) <> 'object' or length(s::text) > 200000) then
    raise exception 'bad sheet';
  end if;
  update events set sheet = s where id = e;
end $$;
revoke all on function public.set_event_sheet(uuid, jsonb) from public, anon;
grant execute on function public.set_event_sheet(uuid, jsonb) to authenticated;

select 'עדכון 69 הותקן' as status;
