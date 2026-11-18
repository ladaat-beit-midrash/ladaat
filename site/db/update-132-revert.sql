-- revert update-132
alter table public.ai_ideas drop column if exists done_at;
