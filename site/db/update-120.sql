-- update-120 · צוות המודלים (משה, 15.11.2026): מונה הוצאה לפונקציית הפרוקסי aiteam
-- הפונקציה aiteam (site/functions/aiteam) מעבירה משימות קוד של העובדים ל-Groq, ‏Cerebras, ‏OpenRouter ו-Gemini.
-- כאן נשמר כמה כבר הוצא, כדי שהיא תעצור לפני התקרה ולעולם לא תגרום לחיוב:
--   'cerebras'           דולרים (הערכה גבוהה בכוונה), תקרה 4$. שגיאת חיוב (402) עוצרת לגמרי (stopped).
--   'gemini:YYYY-MM-DD'  מספר קריאות ביום, כדי לא לאכול את המכסה החינמית של האתר.
-- רק השרת (service_role) ניגש לכאן: אין מדיניות לחברים, ואין הרשאה ל-anon או ל-authenticated.
-- אפשר להריץ פעמיים. ביטול: update-120-revert.sql

create table if not exists public.aiteam_spend (
  bucket      text primary key,
  amount      numeric(14,6) not null default 0,
  calls       int not null default 0,
  stopped     text,
  updated_at  timestamptz not null default now()
);
alter table public.aiteam_spend enable row level security;
revoke all on public.aiteam_spend from public, anon, authenticated;

-- reserves est before a call: refused when the bucket was stopped, or when amount + est would pass cap
create or replace function public.aiteam_take(b text, est numeric, cap numeric) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r public.aiteam_spend;
begin
  insert into public.aiteam_spend (bucket) values (b) on conflict (bucket) do nothing;
  select * into r from public.aiteam_spend where bucket = b for update;
  if r.stopped is not null then return jsonb_build_object('ok', false, 'amount', r.amount, 'stopped', r.stopped); end if;
  if r.amount + est > cap then return jsonb_build_object('ok', false, 'amount', r.amount, 'cap', cap); end if;
  update public.aiteam_spend set amount = amount + est, calls = calls + 1, updated_at = now() where bucket = b returning * into r;
  return jsonb_build_object('ok', true, 'amount', r.amount);
end $$;

-- after the call: the reservation is corrected to the real cost (delta may be negative, never below zero)
create or replace function public.aiteam_settle(b text, delta numeric) returns numeric
language sql security definer set search_path = public as $$
  update public.aiteam_spend set amount = greatest(0, amount + delta), updated_at = now() where bucket = b returning amount;
$$;

-- a billing error or a manual stop: the bucket refuses every call from now on (cleared only by hand, in SQL)
create or replace function public.aiteam_stop(b text, why text) returns void
language sql security definer set search_path = public as $$
  insert into public.aiteam_spend (bucket, stopped) values (b, why)
  on conflict (bucket) do update set stopped = excluded.stopped, updated_at = now();
$$;

revoke all on function public.aiteam_take(text, numeric, numeric) from public, anon, authenticated;
revoke all on function public.aiteam_settle(text, numeric) from public, anon, authenticated;
revoke all on function public.aiteam_stop(text, text) from public, anon, authenticated;
grant execute on function public.aiteam_take(text, numeric, numeric) to service_role;
grant execute on function public.aiteam_settle(text, numeric) to service_role;
grant execute on function public.aiteam_stop(text, text) to service_role;
grant select, insert, update on public.aiteam_spend to service_role;

select 'עדכון 120 הותקן' as status;
