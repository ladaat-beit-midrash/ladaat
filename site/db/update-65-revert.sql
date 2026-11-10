-- לדעת · undo update 65 (the monthly learning summary)
drop function if exists public.digest_admin_redo(text);
drop function if exists public.digest_admin_set(text, jsonb, boolean);
drop function if exists public.digest_source(timestamptz, timestamptz);
drop table if exists public.monthly_digests;
