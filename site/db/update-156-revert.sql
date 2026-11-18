-- revert update-156: what was forwarded to Moshe waits again as before (all of it shown), then the constraint of update-155
update public.ai_proposals set status = 'pending' where status = 'review';
alter table public.ai_proposals drop constraint if exists ai_proposals_status_check;
alter table public.ai_proposals add constraint ai_proposals_status_check check (status in ('pending', 'rejected'));
select 'עדכון 156 בוטל' as status;
