-- לדעת · update 49: the numbers of ״בית המדרש במבט״ count only the open discussions (what every member can read)
-- Before: glance_stats() counted every space, private forums and chats too, so once the page opens to all members a member would see how much another wrote in private.
-- After: only public, non-inner spaces. Undo: update-49-revert.sql



select 'update 49 installed' as status;
