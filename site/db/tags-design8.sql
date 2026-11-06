-- back to the tags from before design 9 (saved by tags-design9.sql), with exams and grants after them
begin;
delete from public.categories;
insert into public.categories (name, sort) select name, sort from public.categories_before9;
insert into public.categories (name, sort) values ('מבחנים',100), ('מלגות',101) on conflict do nothing;
commit;
select count(*) as tags_now from public.categories;
