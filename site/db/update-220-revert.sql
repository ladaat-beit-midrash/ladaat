-- ביטול update-220: החיפוש חוזר למקומות הפתוחים בלבד, והווקטורים של הפורומים הסגורים יורדים
drop function if exists public.search_scope_private(uuid);
drop function if exists public.private_vector_candidates();
drop table if exists public.private_thread_vectors;
select 'עדכון 220 בוטל' as status;
