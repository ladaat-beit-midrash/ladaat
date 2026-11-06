-- ============================================================================
-- לדעת · update 3: the open forum is called "בית המדרש"
-- ============================================================================
update public.spaces set name = 'בית המדרש' where slug = 'general';
select name from public.spaces where slug = 'general';
