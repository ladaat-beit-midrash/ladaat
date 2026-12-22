-- לדעת · update 291: אישור משותף לצ'אט פרטי (משה, 21.12.2026): חבר אחד מאשר, וכל חברי הצ'אט רואים שהעוזר פעיל; רק מי שאישר מבטל את שלו; הצטרפות חבר מוחקת את כל האישורים.
-- privacy-review: מחלקת אבטחה ופרטיות (ענן), 22.12.2026: נסקר ותוקן, מומלץ לעלות. דוח: משרד/מנהל/מסירות-עובדים-15-12/אבטחה-291.md
--   (בדיקה עצמית של הכותב: טבלה אחת חדשה, סגורה לכל חבר (RLS בלי כללים, בלי הרשאות לטבלה). הכול דרך שלוש פונקציות security definer,
--   שמחזירות רק {active, mine}: האם יש אישור פעיל בצ'אט, והאם אחד מהם שלי. בלי שמות ובלי זמנים. מי שאינו חבר בצ'אט מקבל תמיד false ו-false, כמו צ'אט שלא קיים, ואינו יכול לכתוב.)
-- privacy-test: site/tools/staging/ai-chat-consent-test.js ו-site/tools/tests/privacy-leaks.js (מי שאינו בצ'אט לא רואה כלום)
-- married-trace: אין. לא נוגעים בתוכן.
--
-- האישור הוא רק סימן בצד האתר: החסימה בשרת (functions/ai, needs_consent) לא משתנה, וכל קריאה ל-AI עדיין נושאת consent: true בעצמה.
-- בטוח להריץ שוב. ביטול: update-291-revert.sql

create table if not exists public.chat_ai_consent (
  space_id   uuid not null references public.spaces(id) on delete cascade,
  member_id  uuid not null references public.profiles(id) on delete cascade,
  provider   text not null check (provider in ('gemini', 'claude')),
  at         timestamptz not null default now(),
  primary key (space_id, member_id, provider)
);
alter table public.chat_ai_consent enable row level security;      -- no policy: only the functions below read and write it
revoke all on public.chat_ai_consent from anon, authenticated;
grant select, insert, update, delete on public.chat_ai_consent to service_role;
drop trigger if exists a_guard_read_only on public.chat_ai_consent;
create trigger a_guard_read_only before insert or update or delete on public.chat_ai_consent for each statement execute function public.guard_read_only();   -- as every table since update-275

-- a member of this private chat (not an open one), signed in and not removed. Never a married-only chat (there the member is asked every
-- time), nor the fixed one (its members come by is_inner, so a join there would not cancel the approvals), nor a removed one
create or replace function private.chat_ai_member(p_space uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_member() and exists (
    select 1 from spaces s join space_members m on m.space_id = s.id
    where s.id = p_space and s.kind = 'chat' and not s.is_public and not s.married_only and not s.fixed and s.deleted_at is null
      and m.member_id = auth.uid());
$$;
revoke all on function private.chat_ai_member(uuid) from public, anon, authenticated;   -- only the functions below call it, as their owner

-- 1. what a member of the chat sees: is the assistant active for this provider (anyone approved), and is one of the approvals his own.
--    Not a member, or no such chat: the same answer, false and false.
--    An approval counts only while the one who gave it is still in the chat, not removed and not open for viewing only; a viewing-only
--    member never has one of his own, so the window comes to him every time
create or replace function public.chat_ai_consent_state(p_space uuid, p_provider text)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when private.chat_ai_member(p_space) then
    jsonb_build_object(
      'active', exists (select 1 from chat_ai_consent c
          join space_members m on m.space_id = c.space_id and m.member_id = c.member_id
          join profiles p on p.id = c.member_id and p.removed_at is null and not p.read_only
        where c.space_id = p_space and c.provider = p_provider),
      'mine', not public.is_read_only() and exists (select 1 from chat_ai_consent c where c.space_id = p_space and c.provider = p_provider and c.member_id = auth.uid()))
  else jsonb_build_object('active', false, 'mine', false) end;
$$;

-- 2. the member's own approval
create or replace function public.chat_ai_consent_set(p_space uuid, p_provider text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if p_provider not in ('gemini', 'claude') then raise exception 'provider'; end if;
  if not private.chat_ai_member(p_space) then raise exception 'not a member'; end if;
  insert into chat_ai_consent (space_id, member_id, provider) values (p_space, auth.uid(), p_provider) on conflict do nothing;
  return public.chat_ai_consent_state(p_space, p_provider);
end $$;

-- 3. taking it back: only the member's own approvals (every provider), never another member's
create or replace function public.chat_ai_consent_clear(p_space uuid, p_provider text default 'gemini')
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not private.chat_ai_member(p_space) then raise exception 'not a member'; end if;
  delete from chat_ai_consent where space_id = p_space and member_id = auth.uid();
  return public.chat_ai_consent_state(p_space, p_provider);
end $$;

revoke all on function public.chat_ai_consent_state(uuid, text), public.chat_ai_consent_set(uuid, text), public.chat_ai_consent_clear(uuid, text) from public, anon;
grant execute on function public.chat_ai_consent_state(uuid, text), public.chat_ai_consent_set(uuid, text), public.chat_ai_consent_clear(uuid, text) to authenticated;

-- 4. a member who joins the chat cancels every approval: the next request to the assistant asks again, each member for himself
create or replace function public.chat_ai_consent_on_join() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from chat_ai_consent where space_id = new.space_id;
  return null;
end $$;
revoke all on function public.chat_ai_consent_on_join() from public, anon, authenticated;
drop trigger if exists chat_ai_consent_join on public.space_members;
create trigger chat_ai_consent_join after insert on public.space_members for each row execute function public.chat_ai_consent_on_join();
