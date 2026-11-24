-- revert update-239: the eight chosen members no longer see "רקחות וטבחות" (only the rows this update added; the management sees it as before)
delete from public.tag_access a using public.profiles p
where a.tag = 'רקחות וטבחות' and p.id = a.member_id
  and p.name in ('אורי מאיר ציון כהן', 'איציק קלאר', 'יהונתן יוסף שלנגר', 'יואל רוטנברג', 'יוסי כהן', 'ישראל טיקוצינסקי', 'משה לודמיר', 'לדעת את השם');
