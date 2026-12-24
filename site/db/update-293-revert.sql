-- ביטול update-293: קובץ דפדפן שוב לא מתקבל. קבצים שכבר צורפו נשארים.
update storage.buckets set allowed_mime_types = (select array_agg(t) from unnest(allowed_mime_types) t where t <> 'application/vnd.ladaat.html') where id = 'files';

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
         or e->>'type' !~ '^(image/|audio/|video/(mp4|webm|quicktime)$|application/pdf$|application/vnd.openxmlformats-officedocument.wordprocessingml.document$)'
         or e->>'type' ~* 'svg'
         or coalesce(jsonb_typeof(e->'name'), 'string') <> 'string')
  end;
$$;
