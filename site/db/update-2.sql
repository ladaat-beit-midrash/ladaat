-- ============================================================================
-- לדעת · update 2: meetings for chosen members only
-- A meeting with a list of invited members is seen only by them and by the one who
-- opened it; to everyone else it does not exist. Paste into SQL Editor and Run.
-- ============================================================================

alter table public.events add column if not exists invited uuid[];

create or replace function public.can_see_event(e uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_member() and exists (
    select 1 from events ev where ev.id = e
      and (ev.invited is null or ev.created_by = auth.uid() or auth.uid() = any(ev.invited)));
$$;

drop policy if exists "members see meetings" on public.events;
create policy "members see meetings" on public.events for select
  using (public.is_member() and (invited is null or created_by = auth.uid() or auth.uid() = any(invited)));

drop policy if exists "members see answers" on public.event_answers;
create policy "members see answers" on public.event_answers for select using (public.can_see_event(event_id));

drop policy if exists "own answer" on public.event_answers;
create policy "own answer" on public.event_answers for all
  using (member_id = auth.uid()) with check (member_id = auth.uid() and public.can_see_event(event_id));

select 'עדכון 2 הותקן' as status;
