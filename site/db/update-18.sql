-- ============================================================================
-- לדעת · update 18: the smart advisor ("יועץ חכם", משרד\סיכומים\AI.md), approved by Moshe on 2026-10-28
--   ai_advice      the advisor's suggestions to the management, each waiting for "לבצע" or "לדחות".
--                  Design and code suggestions are only recorded: "לבצע" marks them approved for the manager,
--                  who reads them with:  select title, why from ai_advice where kind in ('design','code') and status = 'approved';
--   client_errors  errors the site met in members' browsers, for the advisor's weekly review.
--                  A member writes only their own, at most 20 an hour; only the management reads them
-- Undo: update-18-revert.sql
-- ============================================================================
create table if not exists public.ai_advice (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('tag', 'pin', 'remind', 'setting', 'design', 'code', 'note')),
  title       text not null,
  why         text not null default '',
  action      jsonb,
  status      text not null default 'new' check (status in ('new', 'done', 'dismissed', 'approved')),
  decided_by  uuid references public.profiles(id),
  decided_at  timestamptz,
  created_at  timestamptz not null default now()
);
alter table public.ai_advice enable row level security;
drop policy if exists "management" on public.ai_advice;
create policy "management" on public.ai_advice for all using (public.is_admin()) with check (public.is_admin());

create table if not exists public.client_errors (
  id          uuid primary key default gen_random_uuid(),
  member_id   uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  message     text not null check (char_length(message) <= 500),
  place       text not null default '' check (char_length(place) <= 200),
  created_at  timestamptz not null default now()
);
create index if not exists client_errors_time on public.client_errors (created_at);
alter table public.client_errors enable row level security;
drop policy if exists "write own" on public.client_errors;
create policy "write own" on public.client_errors for insert with check (member_id = auth.uid() and public.is_member());
drop policy if exists "management reads" on public.client_errors;
create policy "management reads" on public.client_errors for select using (public.is_admin());

-- a browser that keeps failing cannot fill the table: 20 an hour per member, and nothing older than 60 days is kept
create or replace function public.guard_client_error() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from client_errors where member_id = new.member_id and created_at > now() - interval '1 hour') >= 20 then
    return null;
  end if;
  delete from client_errors where created_at < now() - interval '60 days';
  return new;
end $$;
drop trigger if exists guard_client_error on public.client_errors;
create trigger guard_client_error before insert on public.client_errors for each row execute function public.guard_client_error();
