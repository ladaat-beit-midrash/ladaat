-- לדעת · undo update 18: the advisor's suggestions and the error log are removed
drop trigger if exists guard_client_error on public.client_errors;
drop function if exists public.guard_client_error();
drop table if exists public.client_errors;
drop table if exists public.ai_advice;
