-- לדעת · update 82, revert: the personal part of "מה למדנו החודש" goes, and the general summary stays as it was
drop function if exists public.forum_digest_due(uuid, timestamptz, timestamptz, text, int, int);
drop function if exists public.forum_digest_source(uuid, timestamptz, timestamptz);
drop table if exists public.forum_digests;
