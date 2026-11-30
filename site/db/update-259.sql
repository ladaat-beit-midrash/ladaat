-- update-259 (security, 30.11.2026): source_cache is closed to members and visitors. Its keys hold the search words ("sefaria:<size>:<q>"),
-- and since the AI helper searches Sefaria from a member's question, those words may come from a closed forum, married-only content or the
-- private chat with עוזר AI. "members read" (update-17) let every member read them. The page never reads this table: only the server
-- functions (sources, ai) do, with service_role. Closed on live and staging by the chief on 30.11; this file fixes it in the record.
-- privacy: closes access only; no function, notification or search is added
-- privacy-test: privacy-leaks.js, sourceCache()
-- Revert: update-259-revert.sql
drop policy if exists "members read" on public.source_cache;
revoke all on public.source_cache from public, anon, authenticated;
grant select, insert, update, delete on public.source_cache to service_role;
