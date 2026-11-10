-- לדעת · ביטול update 80: שומרי הפרופיל, ההודעה והמקום חוזרים לגרסאות הקודמות (schema, update-13, update-11; כולם security invoker כמו ב-update-12),
-- והכללים של הערוץ החי נמחקים. לפני הביטול צריך להחזיר את הדף לערוץ הציבורי (sitedb.js), אחרת הנוכחות וההקלדה ייעצרו.
create or replace function public.guard_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.is_admin is distinct from old.is_admin or new.is_inner is distinct from old.is_inner or new.email is distinct from old.email)
     and not public.is_admin() and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    raise exception 'רק הנהלת בית המדרש יכולה לשנות את זה';
  end if;
  return new;
end $$;

create or replace function public.guard_post() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  if (new.author is distinct from old.author or new.by_ai is distinct from old.by_ai or new.asked_by is distinct from old.asked_by)
     and not public.is_admin() and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    raise exception 'אי אפשר לשנות את כותב ההודעה';
  end if;
  return new;
end $$;

create or replace function public.guard_space() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  if (new.is_public is distinct from old.is_public or new.fixed is distinct from old.fixed
      or new.kind is distinct from old.kind or new.owner is distinct from old.owner)
     and not public.is_admin() and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    raise exception 'רק הנהלת בית המדרש יכולה לשנות את סוג המקום או להפוך אותו לציבורי';
  end if;
  return new;
end $$;

alter function public.guard_profile() security invoker;
alter function public.guard_post() security invoker;
alter function public.guard_space() security invoker;

drop policy if exists "ladaat members listen" on realtime.messages;
drop policy if exists "ladaat members send" on realtime.messages;

select 'עדכון 80 בוטל' as status;
