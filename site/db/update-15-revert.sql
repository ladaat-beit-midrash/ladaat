-- לדעת · undo update 15: the one-step join is removed (the site must first go back to writing the rows itself)
drop function if exists public.apply_to_join(jsonb, uuid[]);
