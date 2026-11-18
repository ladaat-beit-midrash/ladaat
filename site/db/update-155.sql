-- update-155 (Moshe 18.11.2026): a suggestion of the AI representative that the management rejected is kept, marked 'rejected', so the weekly
-- learning knows it and never suggests it (or one like it) again. Only 'pending' ones are shown and counted. decided_at: when it was rejected.
alter table public.ai_proposals add column if not exists status text not null default 'pending';
alter table public.ai_proposals add column if not exists decided_at timestamptz;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'ai_proposals_status_check') then
    alter table public.ai_proposals add constraint ai_proposals_status_check check (status in ('pending', 'rejected'));
  end if;
end $$;
select 'עדכון 155 הותקן' as status;
