-- לדעת · update 71: מצב משפחתי בבקשת הצטרפות (נשוי / רווק), נשמר בצד ונראה רק להנהלה.
-- כל מי שמבקש להצטרף מציין מצב משפחתי. התשובה נשמרת בטבלה נפרדת (application_marital) שרק ההנהלה קוראת, ולא בטבלת הבקשות,
-- כי ממליצים קוראים את הבקשה שהם ממליצים עליה. כשהחשבון נוצר אחרי האישור (on_new_account), היא נכתבת ל-member_marital
-- (update 57), עם set_by = מי שאישר את הבקשה. מי שלא ציין (בקשות ישנות) נשאר כרגיל בלי סימון.
-- אפשר להריץ פעמיים. ביטול: update-71-revert.sql
create table if not exists public.application_marital (
  app_id     uuid primary key references public.applications(id) on delete cascade,
  married    boolean not null,
  created_at timestamptz not null default now()
);
alter table public.application_marital enable row level security;
revoke all on public.application_marital from public, anon, authenticated;
grant insert on public.application_marital to anon, authenticated;
grant select on public.application_marital to authenticated;

-- is this a fresh pending application with no answer yet? (definer: the applicant cannot read the applications table)
create or replace function public.app_marital_open(a uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from applications x where x.id = a and x.status = 'pending' and x.created_at > now() - interval '5 minutes')
     and not exists (select 1 from application_marital m where m.app_id = a);
$$;
revoke all on function public.app_marital_open(uuid) from public;
grant execute on function public.app_marital_open(uuid) to anon, authenticated;

drop policy if exists "applicant states" on public.application_marital;
create policy "applicant states" on public.application_marital for insert to anon, authenticated with check (public.app_marital_open(app_id));
drop policy if exists "management reads" on public.application_marital;
create policy "management reads" on public.application_marital for select to authenticated using (public.is_admin());

-- the application and its answer in one step (security invoker, as in update 15)
create or replace function public.apply_to_join(app jsonb, recommenders uuid[]) returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  new_id uuid := coalesce((app->>'id')::uuid, gen_random_uuid());
  r uuid;
begin
  insert into applications (id, name, email, title, bio, background, photo_url, prefs, invite_id)
  values (new_id, app->>'name', app->>'email', coalesce(app->>'title', ''), app->>'bio', coalesce(app->>'background', ''),
          app->>'photo_url', coalesce(app->'prefs', '{}'::jsonb), (app->>'invite_id')::uuid);
  if app->>'marital' in ('married', 'single') then
    insert into application_marital (app_id, married) values (new_id, app->>'marital' = 'married');
  end if;
  foreach r in array coalesce(recommenders, '{}') loop
    insert into app_recommenders (app_id, member_id) values (new_id, r);
  end loop;
  return new_id;
end $$;
revoke all on function public.apply_to_join(jsonb, uuid[]) from public;
grant execute on function public.apply_to_join(jsonb, uuid[]) to anon, authenticated;

-- the management reads the answers for the application cards
create or replace function public.application_marital_list() returns table (app_id uuid, married boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'הנהלת בית המדרש בלבד'; end if;
  return query select m.app_id, m.married from application_marital m;
end $$;
revoke all on function public.application_marital_list() from public, anon;
grant execute on function public.application_marital_list() to authenticated;

-- the account of an approved applicant, as in the first structure, and now also the marital status they stated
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
  insert into member_marital (member_id, married, set_by, set_at)
    select new.id, m.married, a.decided_by, now() from application_marital m where m.app_id = a.id
    on conflict (member_id) do nothing;
  return new;
end $$;

select 'עדכון 71 הותקן' as status;
