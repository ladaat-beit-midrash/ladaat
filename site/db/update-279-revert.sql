-- ביטול update-279 (מוסתר). העמודה profiles.hidden נמחקת: כל החברים חוזרים להופיע ברשימות.
begin;
drop function if exists public.hidden_ids();
create or replace function public.presence_beat() returns setof uuid
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.is_member() then return; end if;
  insert into public.presence_beats (member_id, at) values (auth.uid(), now())
    on conflict (member_id) do update set at = now();
  return query select b.member_id from public.presence_beats b where b.at > now() - interval '150 seconds';
end $$;
create or replace function public.guard_profile()
returns trigger language plpgsql set search_path = public as $$
begin
  if not public.is_admin() and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    new.removed_at := old.removed_at;
    new.removed_by := old.removed_by;
    new.joined_at := old.joined_at;
  end if;
  if (new.is_admin is distinct from old.is_admin or new.is_inner is distinct from old.is_inner or new.email is distinct from old.email
      or new.read_only is distinct from old.read_only)
     and not public.is_admin() and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    raise exception 'רק הנהלת בית המדרש יכולה לשנות את זה';
  end if;
  return new;
end $$;
drop function if exists public.profile_private();
create function public.profile_private()
returns table (id uuid, prefs jsonb, is_inner boolean, read_only boolean)
language sql stable security definer set search_path = public as $$
  with me as (
    select auth.uid() as uid, public.is_admin() as adm,
           exists (select 1 from profiles x where x.id = auth.uid() and x.is_inner) as inn
  )
  select p.id,
    case when p.id = me.uid or me.adm then coalesce(p.prefs, '{}'::jsonb)
         when jsonb_typeof(p.prefs->'sig') = 'string' then jsonb_build_object('sig', p.prefs->'sig')
         else '{}'::jsonb end,
    case when p.id = me.uid or me.adm or me.inn then coalesce(p.is_inner, false) else false end,
    case when p.id = me.uid or me.adm then p.read_only else false end
  from profiles p, me
  where me.uid is not null and public.is_member()
$$;
revoke execute on function public.profile_private() from public, anon;
grant execute on function public.profile_private() to authenticated;
alter table public.profiles drop column if exists hidden;
commit;
select 'עדכון 279 בוטל' as status;
