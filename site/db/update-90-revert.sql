-- לדעת · ביטול update 90: הכלל של update-71, ובלי רישום תקלות של אורחים.
-- שורות של אורחים (member_id ריק) נמחקות, כדי שהעמודה תחזור להיות חובה.
create or replace function public.app_marital_open(a uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from applications x where x.id = a and x.status = 'pending' and x.created_at > now() - interval '5 minutes')
     and not exists (select 1 from application_marital m where m.app_id = a);
$$;
drop function if exists public.log_visitor_error(text, text);
delete from public.client_errors where member_id is null;
alter table public.client_errors alter column member_id set not null;
select 'עדכון 90 בוטל' as status;
