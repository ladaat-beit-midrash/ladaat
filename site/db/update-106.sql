-- לדעת · update 106: "באתר עכשיו" גם בלי החיבור החי (13.11.2026, משה)
--  הנוכחות נשענה רק על החיבור החי. חבר שהדף שלו עבר לקריאה כל דקה (החיבור חסום אצלו או מלא) לא נראה לאף אחד, וגם לא ראה אף אחד.
--  עכשיו כל דף פתוח (בחזית) אומר "אני כאן" פעם בשתי דקות, ומקבל בחזרה מי אמר זאת ב-150 השניות האחרונות.
--  שורה אחת לכל חבר, בשעון השרת. אין קריאה ישירה לטבלה: רק דרך הפונקציה, ורק לחבר מאושר.
-- אפשר להריץ פעמיים. ביטול: update-106-revert.sql

create table if not exists public.presence_beats (
  member_id uuid primary key references public.profiles(id) on delete cascade,
  at timestamptz not null default now()
);
alter table public.presence_beats enable row level security;
revoke all on public.presence_beats from anon, authenticated;

create or replace function public.presence_beat() returns setof uuid
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.is_member() then return; end if;
  insert into public.presence_beats (member_id, at) values (auth.uid(), now())
    on conflict (member_id) do update set at = now();
  return query select b.member_id from public.presence_beats b where b.at > now() - interval '150 seconds';
end $$;
revoke all on function public.presence_beat() from public, anon;
grant execute on function public.presence_beat() to authenticated;
