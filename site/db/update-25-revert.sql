-- לדעת · undo update 25: the functions go back to update 24, the rule and the marks on posts are removed (removed messages come back)
create or replace function public.note_hidden(target jsonb) returns boolean
language sql stable security definer set search_path = public as $$
  select (coalesce(target->>'t', '') ~ '^[0-9a-f-]{36}$' and public.thread_hidden((target->>'t')::uuid))
      or (coalesce(target->>'s', '') ~ '^[0-9a-f-]{36}$' and public.space_hidden((target->>'s')::uuid));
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
  ) x order by 8 desc;
$$;
drop policy if exists "removed posts are hidden" on public.posts;
drop function if exists public.post_hidden(uuid);
alter table public.posts drop column if exists hidden_at, drop column if exists hidden_by;
