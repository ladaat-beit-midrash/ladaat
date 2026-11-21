-- update-220 (משה 22.11.2026: ״ולדאוג שיהיה מאובטח!״): חיפוש עוזר AI גם בפורומים סגורים, רק למי שחבר בהם.
-- 1. private_thread_vectors: וקטור לכל דיון בפורום סגור, בטבלה נפרדת מ-thread_vectors, כדי שדיון סגור לא יתחבר לעולם ל״דיונים קרובים״
--    של דיון פתוח. RLS מלא, בלי שום הרשאה ל-anon ול-authenticated. רק פונקציות השרת (service_role) קוראות וכותבות.
-- 2. private_vector_candidates(): הדיונים שמקבלים וקטור: פורום סגור (לא צ'אט), לא ״לנשואים בלבד״, דיון לא מחוק,
--    בלי תגית לנשואים ובלי תגית סגורה. תוכן לנשואים ושיחות פרטיות לא נכנסים לכאן לעולם.
-- 3. search_scope_private(member): הדיונים מתוך אלה שהחבר רשאי לראות עכשיו: הוא חבר בפורום (space_members), לא הוסר,
--    והדיון פתוח לו (thread_open_to). הבדיקה רצה בזמן החיפוש, כך שדיון שנמחק או חבר שיצא מהפורום מפסיקים להופיע מיד.
-- בטוח להריץ שוב. ביטול: update-220-revert.sql.

create table if not exists public.private_thread_vectors (
  thread_id  uuid primary key references public.threads(id) on delete cascade,
  space_id   uuid not null references public.spaces(id) on delete cascade,
  vec        real[] not null,
  n_posts    int not null default 0,
  model      text,
  at         timestamptz not null default now()
);
alter table public.private_thread_vectors enable row level security;   -- no policy at all: nobody but the server
revoke all on public.private_thread_vectors from public, anon, authenticated;
grant select, insert, update, delete on public.private_thread_vectors to service_role;

create or replace function public.private_vector_candidates()
returns table (thread_id uuid, space_id uuid)
language sql stable security definer set search_path = public as $$
  select t.id, t.space_id
  from threads t join spaces s on s.id = t.space_id
  where s.kind = 'forum' and not s.is_public and s.deleted_at is null and not coalesce(s.married_only, false)
    and t.deleted_at is null and t.kind is distinct from 'inspiration'
    and not public.tags_married(t.tags)
    and not exists (select 1 from categories c where c.restricted and c.name = any(t.tags));
$$;
revoke all on function public.private_vector_candidates() from public, anon, authenticated;
grant execute on function public.private_vector_candidates() to service_role;

create or replace function public.search_scope_private(p_member uuid)
returns table (thread_id uuid, space_id uuid)
language sql stable security definer set search_path = public as $$
  select c.thread_id, c.space_id
  from public.private_vector_candidates() c
  where p_member is not null
    and exists (select 1 from profiles p where p.id = p_member and p.removed_at is null)
    and exists (select 1 from space_members m where m.space_id = c.space_id and m.member_id = p_member)
    and public.thread_open_to(c.thread_id, p_member);
$$;
revoke all on function public.search_scope_private(uuid) from public, anon, authenticated;
grant execute on function public.search_scope_private(uuid) to service_role;

select 'עדכון 220 הותקן' as status;
