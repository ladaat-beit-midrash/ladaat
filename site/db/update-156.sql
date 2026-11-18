-- update-156 (Moshe 18.11.2026): a suggestion of the AI representative goes to the manager first ('pending'). The manager forwards one that is
-- worth it to Moshe ('review'), or rejects it ('rejected'). The management's page shows and counts only 'review'. Safe to run again.
alter table public.ai_proposals drop constraint if exists ai_proposals_status_check;
alter table public.ai_proposals add constraint ai_proposals_status_check check (status in ('pending', 'review', 'rejected'));
select 'עדכון 156 הותקן' as status;
