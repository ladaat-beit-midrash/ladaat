-- design 9: the six orders of the Mishnah, then exams and grants. Threads keep their tags (text), so going back restores them.
-- the tags as they were are kept in categories_before9, for tags-design8.sql
begin;
create table if not exists public.categories_before9 as select * from public.categories;
alter table public.categories_before9 enable row level security;
delete from public.categories;
insert into public.categories (name, sort) values
  ('זרעים',1), ('מועד',2), ('נשים',3), ('נזיקין',4), ('קדשים',5), ('טהרות',6), ('מבחנים',7), ('מלגות',8);
commit;
select count(*) as tags_now from public.categories;
