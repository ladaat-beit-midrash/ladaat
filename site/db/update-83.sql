-- לדעת · update 83: בקשות הצטרפות מבחוץ לא יכולות למלא את המסד (סריקת האבטחה, 11.11.2026)
-- הטופס פתוח לכל מי שאינו מחובר, ולכן on_application מוסיף שני גבולות לפני השמירה:
--   • עד 20 בקשות בשעה מכל האתר יחד (חוץ מבקשה שההנהלה מכניסה). בקשה מעבר לזה נדחית בהודעה ברורה, ואפשר לנסות שוב אחר כך.
--   • אורך: שם, תואר וכתובת עד 254 תווים; "על עצמי" ו"רקע" עד 6000; ההעדפות עד 4000.
-- ההזמנות נשארות כמו ב-update-27: הזמנה עובדת פעם אחת, ורק לכתובת שאליה נשלחה.
-- אפשר להריץ פעמיים. ביטול: update-83-revert.sql
create or replace function public.on_application() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    if (select count(*) from applications where created_at > now() - interval '1 hour') >= 20 then
      raise exception 'הגיעו הרבה בקשות הצטרפות בשעה האחרונה. אפשר לנסות שוב בעוד שעה.';
    end if;
    if length(coalesce(new.name, '')) > 254 or length(coalesce(new.title, '')) > 254 or length(coalesce(new.email, '')) > 254
       or length(coalesce(new.bio, '')) > 6000 or length(coalesce(new.background, '')) > 6000
       or length(coalesce(new.prefs::text, '')) > 4000 then
      raise exception 'אחד השדות בבקשה ארוך מדי.';
    end if;
  end if;
  if new.invite_id is not null then
    new.invite_id := coalesce(public.invitation_target(new.invite_id), new.invite_id);
    update invitations set status = 'used'
      where id = new.invite_id and status = 'sent' and lower(email) = lower(new.email);
    if not found then new.invite_id := null; end if;
  end if;
  return new;
end $$;

select 'עדכון 83 הותקן' as status;
