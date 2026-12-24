-- update-293 (פנייה 9a73524f, 24.12.2026): צירוף קובץ דפדפן (html) להורדה בלבד.
-- 1. סל הקבצים 'files' מקבל גם application/vnd.ladaat.html, סוג משלנו שהדפדפן לא מציג ולא מריץ. text/html נשאר אסור.
-- 2. post_files_ok: אותו סוג מותר גם ברשימת הקבצים של הודעה. כל השאר כמו ב-update-234.
-- בטוח להריץ שוב. ביטול: update-293-revert.sql.
-- privacy: אין שינוי במי קורא: כללי הגישה של הסל ושל ההודעות (update-4, can_read_file) נשארים כמו שהם.
-- privacy-test: site/tools/staging/sql-tests.js 293 (הסוג שלנו מתקבל, text/html ו-svg נדחים)
-- privacy-review: המנהל, 24.12.2026: רק סוג קובץ נוסף בסל ובבדיקת ההודעה; מי קורא לא משתנה; הקובץ נשמר ומוגש בסוג שהדפדפן מוריד ולא מריץ, ו-text/html ו-svg נשארים אסורים. משה אישר: ״להעלות כך״.
update storage.buckets
  set allowed_mime_types = (select array_agg(distinct t) from unnest(coalesce(allowed_mime_types, '{}'::text[]) || array['application/vnd.ladaat.html']) t)
  where id = 'files';

create or replace function public.post_files_ok(f jsonb, space uuid) returns boolean
language sql immutable set search_path = pg_catalog as $$
  select case
    when f is null or jsonb_typeof(f) = 'null' then true
    when jsonb_typeof(f) <> 'array' or jsonb_array_length(f) > 50 then false
    else not exists (
      select 1 from jsonb_array_elements(f) e
      where jsonb_typeof(e) <> 'object'
         or e ? 'data'
         or jsonb_typeof(e->'path') is distinct from 'string'
         or e->>'path' not like 'spaces/' || space::text || '/%'
         or e->>'path' like '%..%'
         or jsonb_typeof(e->'type') is distinct from 'string'
         or e->>'type' !~ '^(image/|audio/|video/(mp4|webm|quicktime)$|application/pdf$|application/vnd.openxmlformats-officedocument.wordprocessingml.document$|application/vnd\.ladaat\.html$)'
         or e->>'type' ~* 'svg'
         or coalesce(jsonb_typeof(e->'name'), 'string') <> 'string')
  end;
$$;
