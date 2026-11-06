-- ============================================================================
-- לדעת · update 12: guard_profile never fired (security fix, משרד\סיכומים\אבטחה.md, C0)
--   guard_profile was SECURITY DEFINER, so current_user was its owner (postgres) and the
--   "current_user not in ('postgres', ...)" bypass always matched: any member could set is_admin,
--   is_inner or email on their own profile. Same bug the manager found in update-11.
-- security invoker on purpose: under security definer, current_user is the owner and the guard never fires.
-- Undo: update-12-revert.sql
-- ============================================================================
alter function public.guard_profile() security invoker;
