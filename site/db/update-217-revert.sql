-- update-217-revert: ההתראה של סימון שהוסר נשארת, כמו קודם
drop trigger if exists notes_on_reaction_gone on public.reactions;
drop function if exists public.notes_on_reaction_gone();
drop trigger if exists notes_on_gem on public.moderation_queue;
drop function if exists public.notes_on_gem();
