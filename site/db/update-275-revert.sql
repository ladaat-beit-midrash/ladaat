-- ביטול update-275 (צפייה בלבד). העמודה profiles.read_only נמחקת: מי שהיה בצפייה בלבד חוזר לכתוב.
begin;
do $$ declare t text; begin
  for t in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relispartition
  loop execute format('drop trigger if exists a_guard_read_only on public.%I', t); end loop;
end $$;
drop policy if exists "read-only members write only photos" on storage.objects;
drop function if exists public.profile_private();
create function public.profile_private()
returns table (id uuid, prefs jsonb, is_inner boolean)
language sql stable security definer set search_path = public as $$
  with me as (
    select auth.uid() as uid, public.is_admin() as adm,
           exists (select 1 from profiles x where x.id = auth.uid() and x.is_inner) as inn
  )
  select p.id,
    case when p.id = me.uid or me.adm then coalesce(p.prefs, '{}'::jsonb)
         when jsonb_typeof(p.prefs->'sig') = 'string' then jsonb_build_object('sig', p.prefs->'sig')
         else '{}'::jsonb end,
    case when p.id = me.uid or me.adm or me.inn then coalesce(p.is_inner, false) else false end
  from profiles p, me
  where me.uid is not null and public.is_member()
$$;
revoke execute on function public.profile_private() from public, anon;
grant execute on function public.profile_private() to authenticated;
create or replace function public.guard_profile()
returns trigger language plpgsql set search_path = public as $$
begin
  if not public.is_admin() and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    new.removed_at := old.removed_at;
    new.removed_by := old.removed_by;
    new.joined_at := old.joined_at;
  end if;
  if (new.is_admin is distinct from old.is_admin or new.is_inner is distinct from old.is_inner or new.email is distinct from old.email)
     and not public.is_admin() and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    raise exception 'רק הנהלת בית המדרש יכולה לשנות את זה';
  end if;
  return new;
end $$;
drop function if exists public.guard_read_only();
drop function if exists public.is_read_only();
alter table public.profiles drop column if exists read_only;
commit;
select 'עדכון 275 בוטל' as status;
