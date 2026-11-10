-- לדעת · ביטול עדכון 71: הפונקציות חוזרות לנוסח הקודם, והטבלה של התשובות נמחקת. סימונים שכבר נכתבו ב-member_marital נשארים.
create or replace function public.apply_to_join(app jsonb, recommenders uuid[]) returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  new_id uuid := coalesce((app->>'id')::uuid, gen_random_uuid());
  r uuid;
begin
  insert into applications (id, name, email, title, bio, background, photo_url, prefs, invite_id)
  values (new_id, app->>'name', app->>'email', coalesce(app->>'title', ''), app->>'bio', coalesce(app->>'background', ''),
          app->>'photo_url', coalesce(app->'prefs', '{}'::jsonb), (app->>'invite_id')::uuid);
  foreach r in array coalesce(recommenders, '{}') loop
    insert into app_recommenders (app_id, member_id) values (new_id, r);
  end loop;
  return new_id;
end $$;
create or replace function public.on_new_account() returns trigger
language plpgsql security definer set search_path = public as $$
declare a applications;
begin
  select * into a from applications where lower(email) = lower(new.email) and status = 'approved'
    order by decided_at desc limit 1;
  if a.id is null then
    raise exception 'הכתובת הזו עדיין לא אושרה על ידי הנהלת בית המדרש';
  end if;
  insert into profiles (id, name, email, title, bio, background, photo_url, prefs)
    values (new.id, a.name, new.email, coalesce(a.title,''), a.bio, coalesce(a.background,''), a.photo_url,
            '{"tagMail": true, "weekly": true, "freq": "day"}'::jsonb || coalesce(a.prefs, '{}'::jsonb))
    on conflict (id) do nothing;
  insert into credit_balances (member_id) values (new.id) on conflict do nothing;
  return new;
end $$;
drop function if exists public.application_marital_list();
drop table if exists public.application_marital;
drop function if exists public.app_marital_open(uuid);
select 'update 71 reverted' as status;
