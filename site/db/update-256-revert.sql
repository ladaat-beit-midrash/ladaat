-- revert of update-256 ("עזר לי" / "לא עזר"): the weekly summary and the marks
drop function if exists public.ai_feedback_week();
drop table if exists public.ai_feedback;
