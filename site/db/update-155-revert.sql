-- revert update-155: the rejected suggestions are removed (as a rejection did before), then the columns
delete from public.ai_proposals where status = 'rejected';
alter table public.ai_proposals drop constraint if exists ai_proposals_status_check;
alter table public.ai_proposals drop column if exists decided_at;
alter table public.ai_proposals drop column if exists status;
select 'עדכון 155 בוטל' as status;
