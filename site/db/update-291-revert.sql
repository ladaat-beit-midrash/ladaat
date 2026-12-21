-- לדעת · update 291 revert: מוריד את האישור המשותף לצ'אט פרטי
drop trigger if exists chat_ai_consent_join on public.space_members;
drop function if exists public.chat_ai_consent_on_join();
drop function if exists public.chat_ai_consent_clear(uuid, text);
drop function if exists public.chat_ai_consent_set(uuid, text);
drop function if exists public.chat_ai_consent_state(uuid, text);
drop function if exists private.chat_ai_member(uuid);
drop table if exists public.chat_ai_consent;
