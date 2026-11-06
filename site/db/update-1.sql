-- ============================================================================
-- לדעת · update 1: what the site needs in addition to schema.sql
-- Paste into Supabase › SQL Editor and press Run. Safe to run again.
-- ============================================================================

-- a visitor applying to join names recommenders by their full name; only the id comes back
create or replace function public.member_by_name(member_name text) returns uuid
language sql stable security definer set search_path = public as $$
  select id from profiles where name = btrim(regexp_replace(member_name, '\s+', ' ', 'g')) limit 1;
$$;
grant execute on function public.member_by_name(text) to anon, authenticated;

-- an invitation link: the address it was sent to, while it is still open
create or replace function public.invitation_email(invitation uuid) returns text
language sql stable security definer set search_path = public as $$
  select email from invitations where id = invitation and status = 'sent';
$$;
grant execute on function public.invitation_email(uuid) to anon, authenticated;

-- an application that came from an invitation marks the invitation as used
create or replace function public.on_application() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.invite_id is not null then
    update invitations set status = 'used', app_id = new.id
      where id = new.invite_id and status = 'sent' and lower(email) = lower(new.email);
    if not found then new.invite_id := null; end if;
  end if;
  return new;
end $$;
drop trigger if exists on_application on public.applications;
create trigger on_application before insert on public.applications for each row execute function public.on_application();

-- any member may tag a thread and count a view; everything else stays with the author and the management
drop policy if exists "author or management edits" on public.threads;
create policy "members update threads they see" on public.threads for update using (public.can_see_space(space_id));
create or replace function public.guard_thread() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and new.author is distinct from auth.uid() and not public.is_admin() then
    if new.title is distinct from old.title or new.abstract is distinct from old.abstract or new.kind is distinct from old.kind
       or new.pinned is distinct from old.pinned or new.space_id is distinct from old.space_id or new.author is distinct from old.author then
      raise exception 'רק כותב השרשור או ההנהלה יכולים לשנות את זה';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists guard_thread on public.threads;
create trigger guard_thread before update on public.threads for each row execute function public.guard_thread();

-- a post written by the AI representative at a member's request is saved under that member's request
drop policy if exists "write a post" on public.posts;
create policy "write a post" on public.posts for insert with check (
  public.can_see_space(space_id) and (
    (author = auth.uid() and not by_ai) or (by_ai and author is null and asked_by = auth.uid())));
drop policy if exists "edit or delete own post" on public.posts;
create policy "edit or delete own post" on public.posts for update using (
  public.can_see_space(space_id) and (author = auth.uid() or (by_ai and asked_by = auth.uid())));

-- live updates: these tables tell the site when something changes
do $$ declare t text; begin
  foreach t in array array['posts','threads','reactions','poll_votes','notifications','events','event_answers','space_members','spaces','chavruta']
  loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

select 'עדכון 1 הותקן' as status;
