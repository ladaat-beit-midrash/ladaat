-- update-239 (Moshe 24.11.2026): who sees the closed tag "רקחות וטבחות" (update-33). Until now only the management saw it.
-- The chosen members are added to tag_access, the table the database's own reading rules check (tags_open_to): the tag, its discussions,
-- their messages and the notices about them open to them. Only additions: nothing is removed, and running it twice changes nothing.
-- The members are found by their exact name; the last select shows, for each name, how many members carry it and whether they now see the tag.
-- A name with 0 was not found (spelled differently?), and one with 2 or more matched more than one member: check those before going on.
insert into public.tag_access (tag, member_id)
select 'רקחות וטבחות', p.id
from public.profiles p
where p.removed_at is null
  and p.name in ('אורי מאיר ציון כהן', 'איציק קלאר', 'יהונתן יוסף שלנגר', 'יואל רוטנברג', 'יוסי כהן', 'ישראל טיקוצינסקי', 'משה לודמיר', 'לדעת את השם')
  and exists (select 1 from public.categories c where c.name = 'רקחות וטבחות' and c.restricted)
on conflict (tag, member_id) do nothing;

select w.name,
  (select count(*) from public.profiles p where p.name = w.name and p.removed_at is null) as members_with_this_name,
  (select count(*) from public.tag_access a join public.profiles p on p.id = a.member_id where a.tag = 'רקחות וטבחות' and p.name = w.name) as now_see_the_tag
from (values ('אורי מאיר ציון כהן'), ('איציק קלאר'), ('יהונתן יוסף שלנגר'), ('יואל רוטנברג'), ('יוסי כהן'), ('ישראל טיקוצינסקי'), ('משה לודמיר'), ('לדעת את השם')) as w(name)
order by w.name;
