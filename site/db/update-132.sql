-- update-132 (Moshe 18.11.2026): an idea of the AI representative that the management approved goes to the manager by itself,
-- and once the manager has done it, it leaves the list ("closed" stays closed). done_at: when the manager finished it.
alter table public.ai_ideas add column if not exists done_at timestamptz;
-- the summaries the ideas of 28.10-10.11 asked for already exist (the weekly and monthly summaries): done
update public.ai_ideas set done_at = now() where done_at is null and created_at < '2026-11-11';
