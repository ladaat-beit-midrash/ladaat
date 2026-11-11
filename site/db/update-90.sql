-- לדעת · update 90: מוזמן יכול להצטרף שוב, ותקלות של מי שעוד לא חבר נרשמות (11.11.2026)
--  1. מאז update-71 כל מוזמן נכשל בשליחת הטופס: link_application מאשר את הבקשה מיד אחרי השמירה (update-30), ורק אחר כך
--     apply_to_join שומר את המצב המשפחתי, והכלל app_marital_open הסכים רק לבקשה "ממתינה". השמירה כולה בוטלה (42501),
--     בלי בקשה ובלי שום רישום. עכשיו הכלל מקבל גם בקשה שאושרה זה עתה בהזמנה (באותן חמש דקות, ופעם אחת בלבד).
--     נבדק בפרויקט הבדיקה: לפני העדכון 42501, אחריו הבקשה נשמרת ומאושרת, והחשבון נוצר עם המצב המשפחתי.
--  2. client_errors קיבל רק שורות של חברים, ולכן תקלה בטופס ההצטרפות לא השאירה זכר. log_visitor_error כותבת שורה בלי חבר
--     (member_id ריק), מקוצרת, ועד 60 בשעה לכל האתר יחד, כדי שאיש לא ימלא את הטבלה מבחוץ.
-- אפשר להריץ פעמיים. ביטול: update-90-revert.sql

-- 1 --------------------------------------------------------------------------------------------------------
create or replace function public.app_marital_open(a uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from applications x where x.id = a and x.created_at > now() - interval '5 minutes'
                   and (x.status = 'pending' or (x.status = 'approved' and x.invite_id is not null)))
     and not exists (select 1 from application_marital m where m.app_id = a);
$$;
revoke all on function public.app_marital_open(uuid) from public;
grant execute on function public.app_marital_open(uuid) to anon, authenticated;

-- 2 --------------------------------------------------------------------------------------------------------
alter table public.client_errors alter column member_id drop not null;

create or replace function public.log_visitor_error(message text, place text default '') returns void
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(btrim(message), '') = '' then return; end if;
  if (select count(*) from client_errors where member_id is null and created_at > now() - interval '1 hour') >= 60 then return; end if;
  insert into client_errors (member_id, message, place)
    values (null, left('[visitor] ' || message, 500), left(coalesce(place, ''), 200));
end $$;
revoke all on function public.log_visitor_error(text, text) from public;
grant execute on function public.log_visitor_error(text, text) to anon, authenticated;

select 'עדכון 90 הותקן' as status;
