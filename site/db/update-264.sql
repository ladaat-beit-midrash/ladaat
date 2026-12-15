-- update-264 (ביצועים, 15.12.2026): אינדקס (model, at) ל-ai_gemini_calls. העוזר סופר לפני כל קריאה ל-Google כמה קריאות היו למודל
-- הזה מאז זמן מסוים (functions/ai, where model = … and at >= …). עד עכשיו היה אינדקס רק על at, והספירה עברה על כל המודלים.
-- privacy: אינדקס בלבד, בלי פונקציה ובלי תוכן. בטוח להריץ שוב. ביטול: update-264-revert.sql.
create index if not exists ai_gemini_calls_model_at on public.ai_gemini_calls (model, at);
select 'עדכון 264 הותקן: אינדקס (model, at) ל-ai_gemini_calls' as status;
