-- לדעת · update 100: Word files (.docx) may be attached to messages (Moshe, 12.11.2026)
-- 1. the files bucket accepts .docx beside images, PDF and recordings; the size limit stays 20MB. Only .docx: a .docm (macros) or an
--    old .doc (which may carry macros) is refused, by the bucket and by the message check.
-- 2. post_files_ok (update-53) accepts the .docx type in a message's files. Everything else in it is unchanged. Safe to run again.

update storage.buckets set allowed_mime_types = array['image/*', 'application/pdf', 'audio/*', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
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
         or e->>'type' !~ '^(image/|audio/|application/pdf$|application/vnd.openxmlformats-officedocument.wordprocessingml.document$)'
         or e->>'type' ~* 'svg'
         or coalesce(jsonb_typeof(e->'name'), 'string') <> 'string')
  end;
$$;
