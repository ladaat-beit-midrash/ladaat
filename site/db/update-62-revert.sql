-- undoes update-62.sql. A site with config.js serverSearch falls back to searching and counting in the page once this has run.
-- pg_trgm itself stays: it is harmless, and another update may come to use it.
drop function if exists public.unread_counts();
drop function if exists public.search_posts(text, timestamptz, int);
drop index if exists public.posts_text_trgm;
