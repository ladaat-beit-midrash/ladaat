-- back to the tags of design 1 to 7 (saved by tags-design9.sql in categories_before9). Thread tags were never changed.
begin;
delete from public.categories;
insert into public.categories (name, sort) select name, sort from public.categories_before9;
commit;
select count(*) as tags_now from public.categories;
