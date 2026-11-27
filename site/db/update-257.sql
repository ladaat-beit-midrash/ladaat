-- update-257 (Moshe 28.11.2026, "8. כן, מאשר"): the health line of "המשרד". Once a day the chief manager writes settings 'office_health'
-- (site/tools/health-line.js: the deploys that stopped and the night's tests, from his own computer); the page adds to it the errors
-- members' pages reported (client_errors, read by the management already). Members do not read it: only the policy changes here.
-- After update-253. Revert: update-257-revert.sql
drop policy if exists "members read settings" on public.settings;
create policy "members read settings" on public.settings for select using (public.is_member() and key not in ('office_map', 'office_open', 'office_health'));
