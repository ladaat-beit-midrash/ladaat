-- לדעת · update 286 revert: מסיר את bridge_mark_link. קישורי הסימון שכבר נשלחו במיילים יקבלו מ-mail שגיאה ויציגו ״לא הצליח״, בלי נזק.
drop function if exists public.bridge_mark_link(uuid, uuid, text, boolean);
select 'עדכון 286 בוטל' as status;
