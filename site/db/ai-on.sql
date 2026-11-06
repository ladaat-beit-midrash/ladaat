-- לדעת · turning the AI on ("תפעיל AI", Moshe, 2026-10-28)
-- The code switch is already on (DESIGN = 1 → DESIGNS[1].ai = true) and settings.ai.enabled is already true.
-- This only fixes the saved Gemini model: gemini-3.6-flash allows about 20 free calls a day, Flash-Lite about 500.
-- Undo: update settings set value = jsonb_set(value, '{geminiModel}', '"gemini-3.6-flash"') where key = 'billing';
update public.settings
   set value = jsonb_set(value, '{geminiModel}', '"gemini-3.5-flash-lite"')
 where key = 'billing';
select value->>'geminiModel' as gemini_model,
       (select value->>'enabled' from public.settings where key = 'ai') as ai_enabled
  from public.settings where key = 'billing';
