-- ============================================================================
-- לדעת · update 25: silent removal of a single message, by the management
-- Moshe: "תעשה שאני יכול למחוק הודעות ספציפיות גם בתוך הכללי"
--   Like update 24: the post is only marked (hidden_at, hidden_by), and from then on no member can read it,
--   not even through the API; the notifications that point to it are hidden and never emailed.
--   (The older "deleted" flag stays as it was: that one leaves "ההודעה נמחקה" in place.)
--   The management sees it in "שרשורים שנמחקו" and can bring it back.
-- Undo: update-25-revert.sql
-- ============================================================================

alter table public.posts add column if not exists hidden_at timestamptz, add column if not exists hidden_by uuid references public.profiles(id);

create or replace function public.post_hidden(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from posts po where po.id = p and po.hidden_at is not null);
$$;

drop policy if exists "removed posts are hidden" on public.posts;
create policy "removed posts are hidden" on public.posts as restrictive for select using (hidden_at is null);

-- a notification also points to a removed item when its post was removed
create or replace function public.note_hidden(target jsonb) returns boolean
language sql stable security definer set search_path = public as $$
  select (coalesce(target->>'t', '') ~ '^[0-9a-f-]{36}$' and public.thread_hidden((target->>'t')::uuid))
      or (coalesce(target->>'s', '') ~ '^[0-9a-f-]{36}$' and public.space_hidden((target->>'s')::uuid))
      or (coalesce(target->>'p', '') ~ '^[0-9a-f-]{36}$' and public.post_hidden((target->>'p')::uuid));
$$;

create or replace function public.admin_hide(kind text, target uuid, hide boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'רק הנהלת בית המדרש יכולה למחוק'; end if;
  if kind = 'thread' then
    update threads set deleted_at = case when hide then now() end, deleted_by = case when hide then auth.uid() end where id = target;
  elsif kind = 'space' then
    update spaces set deleted_at = case when hide then now() end, deleted_by = case when hide then auth.uid() end
      where id = target and not is_public and not fixed;
  elsif kind = 'post' then
    update posts set hidden_at = case when hide then now() end, hidden_by = case when hide then auth.uid() end where id = target;
  else raise exception 'סוג לא מוכר';
  end if;
  if not found then raise exception 'לא נמצא'; end if;
end $$;

create or replace function public.admin_hidden()
returns table (kind text, id uuid, title text, space_id uuid, space_name text, space_kind text, members uuid[], deleted_at timestamptz, deleted_by uuid)
language sql stable security definer set search_path = public as $$
  select * from (
    select 'thread'::text, t.id, t.title, t.space_id, sp.name, sp.kind, null::uuid[], t.deleted_at, t.deleted_by
      from threads t join spaces sp on sp.id = t.space_id where t.deleted_at is not null and public.is_admin()
    union all
    select 'space'::text, sp.id, sp.name, sp.id, sp.name, sp.kind, array(select m.member_id from space_members m where m.space_id = sp.id), sp.deleted_at, sp.deleted_by
      from spaces sp where sp.deleted_at is not null and public.is_admin()
    union all
    select 'post'::text, po.id, left(coalesce(po.text, ''), 120), po.space_id, coalesce(t.title, sp.name), sp.kind, array[po.author], po.hidden_at, po.hidden_by
      from posts po join spaces sp on sp.id = po.space_id left join threads t on t.id = po.thread_id
      where po.hidden_at is not null and public.is_admin()
  ) x order by 8 desc;
$$;

revoke all on function public.admin_hide(text, uuid, boolean) from public, anon;
revoke all on function public.admin_hidden() from public, anon;
grant execute on function public.admin_hide(text, uuid, boolean) to authenticated;
grant execute on function public.admin_hidden() to authenticated;
