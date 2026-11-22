-- update-221 (משה 23.11.2026): מפתח Gemini אישי לכל חבר, ותרומה שלו לבית המדרש.
-- 1. member_ai_keys: שורה לכל חבר שחיבר מפתח. המפתח עצמו נשמר מוצפן ב-Vault של Supabase (vault.secrets), ובטבלה רק המזהה שלו
--    וארבעת התווים האחרונים. RLS מלא, בלי שום הרשאה ל-anon ול-authenticated. רק פונקציית השרת (service_role) קוראת וכותבת.
-- 2. ai_key_use: כמה פעמים השתמשו בכל מפתח, לפי יום (יום של Google, שמתחיל בחצות בקליפורניה) ודגם. מזה נבנים:
--    מספר השימושים החודשי שהתורם רואה (רק מספר, בלי מי), הגבול של המאגר לכל מפתח (60% מהיום של הדגם, והשאר נשמר לבעליו)
--    והגבול היומי של חבר מהמאגר. נמחק אחרי 40 יום.
-- 3. ai_key_tries: ניסיונות חיבור, כדי שאי אפשר יהיה לבדוק דרך האתר מפתחות בלי סוף (8 בשעה).
-- 4. הפונקציות (security definer, רק service_role): ai_key_save, ai_key_drop, ai_key_donate, ai_key_status, ai_keys_for, ai_key_used,
--    ai_key_skip, ai_key_try. כיבוי התרומה או ניתוק מוציאים את המפתח מהמאגר מיד (ai_keys_for קורא את המצב בכל בקשה).
-- שיחות פרטיות ותוכן לנשואים לא נשלחים לשום מודל, בשום מפתח: הבדיקה הזו נעשית בשרת לפני הבקשה, וכאן היא לא משתנה.
-- בטוח להריץ שוב. ביטול: update-221-revert.sql.

create table if not exists public.member_ai_keys (
  member_id  uuid primary key references public.profiles(id) on delete cascade,
  secret_id  uuid not null,
  last4      text not null,
  donate     boolean not null default false,
  bad        boolean not null default false,          -- Google refused the key (deleted or blocked): skipped until it is connected again
  skip       jsonb not null default '{}'::jsonb,       -- per model: skipped until this time (its quota was used)
  last_pool  timestamptz,                              -- the pool takes the key that waited longest
  at         timestamptz not null default now()
);
alter table public.member_ai_keys enable row level security;   -- no policy at all: nobody but the server
revoke all on public.member_ai_keys from public, anon, authenticated;
grant select, insert, update, delete on public.member_ai_keys to service_role;

create table if not exists public.ai_key_use (
  owner_id uuid not null,
  user_id  uuid not null,
  day      date not null,
  model    text not null,
  n        int not null default 0,
  primary key (owner_id, user_id, day, model)
);
alter table public.ai_key_use enable row level security;
revoke all on public.ai_key_use from public, anon, authenticated;
grant select, insert, update, delete on public.ai_key_use to service_role;

create table if not exists public.ai_key_tries (member_id uuid not null, at timestamptz not null default now());
create index if not exists ai_key_tries_member on public.ai_key_tries (member_id, at);
alter table public.ai_key_tries enable row level security;
revoke all on public.ai_key_tries from public, anon, authenticated;
grant select, insert, update, delete on public.ai_key_tries to service_role;

-- Google's day (midnight in California), as in update-89
create or replace function public.ai_key_day() returns date language sql stable as $$
  select (now() at time zone 'America/Los_Angeles')::date;
$$;

-- a try to connect a key: false after 8 in the last hour
create or replace function public.ai_key_try(p_member uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from ai_key_tries where at < now() - interval '1 day';
  select count(*) into n from ai_key_tries where member_id = p_member and at > now() - interval '1 hour';
  if n >= 8 then return false; end if;
  insert into ai_key_tries (member_id) values (p_member);
  return true;
end $$;

-- a key that Google accepted: into the Vault (a new secret, or the member's old one replaced)
create or replace function public.ai_key_save(p_member uuid, p_key text, p_last4 text) returns void
language plpgsql security definer set search_path = public, vault as $$
declare old uuid; sid uuid;
begin
  if p_member is null or coalesce(p_key, '') !~ '^[A-Za-z0-9_.\-]{30,200}$' then raise exception 'bad key'; end if;
  select secret_id into old from member_ai_keys where member_id = p_member;
  if old is not null and exists (select 1 from vault.secrets where id = old) then
    perform vault.update_secret(old, p_key);
    update member_ai_keys set last4 = left(p_last4, 4), bad = false, skip = '{}'::jsonb, at = now() where member_id = p_member;
  else
    sid := vault.create_secret(p_key, 'member-gemini-' || p_member::text || '-' || extract(epoch from now())::bigint, 'מפתח Gemini אישי של חבר (update-221)');
    insert into member_ai_keys (member_id, secret_id, last4) values (p_member, sid, left(p_last4, 4))
      on conflict (member_id) do update set secret_id = excluded.secret_id, last4 = excluded.last4, bad = false, skip = '{}'::jsonb, at = now();
  end if;
end $$;

-- disconnect: the secret itself is deleted from the Vault, and the key leaves the pool at once
create or replace function public.ai_key_drop(p_member uuid) returns void
language plpgsql security definer set search_path = public, vault as $$
declare sid uuid;
begin
  select secret_id into sid from member_ai_keys where member_id = p_member;
  delete from member_ai_keys where member_id = p_member;
  if sid is not null then delete from vault.secrets where id = sid; end if;
end $$;

create or replace function public.ai_key_donate(p_member uuid, p_on boolean) returns boolean
language sql security definer set search_path = public as $$
  update member_ai_keys set donate = coalesce(p_on, false) where member_id = p_member returning donate;
$$;

-- what the member's own settings show: connected, the last four, donating, and how many times others used it this month (a number only)
create or replace function public.ai_key_status(p_member uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when k.member_id is null then jsonb_build_object('on', false) else jsonb_build_object(
    'on', true, 'last4', k.last4, 'donate', k.donate, 'bad', k.bad,
    'helped', coalesce((select sum(u.n) from ai_key_use u where u.owner_id = p_member and u.user_id <> p_member
      and u.day >= date_trunc('month', public.ai_key_day())::date), 0)) end
  from (select 1) one left join member_ai_keys k on k.member_id = p_member;
$$;

-- the keys for one request of a member, in order: his own key, then up to three donated keys of others (the one that waited longest
-- first). A key that is bad, skipped for this model, or (in the pool) used today past its share is left out; so is the whole pool
-- for a member who took his day's share from it. The decrypted key leaves the database only to the server.
create or replace function public.ai_keys_for(p_member uuid, p_model text, p_share int, p_member_day int)
returns table (owner_id uuid, key text, own boolean)
language sql stable security definer set search_path = public, vault as $$
  with ok as (
    select k.* from member_ai_keys k
    where not k.bad and coalesce((k.skip ->> p_model)::timestamptz, '-infinity') < now()
  )
  (select k.member_id, s.decrypted_secret, true from ok k join vault.decrypted_secrets s on s.id = k.secret_id where k.member_id = p_member)
  union all
  (select k.member_id, s.decrypted_secret, false from ok k join vault.decrypted_secrets s on s.id = k.secret_id
    where k.donate and k.member_id <> p_member
      and coalesce((select sum(u.n) from ai_key_use u where u.user_id = p_member and u.owner_id <> p_member and u.day = public.ai_key_day()), 0) < p_member_day
      and coalesce((select sum(u.n) from ai_key_use u where u.owner_id = k.member_id and u.user_id <> k.member_id and u.model = p_model and u.day = public.ai_key_day()), 0) < p_share
    order by k.last_pool nulls first
    limit 3);
$$;

-- one call made on a key: counted, and the pool's turn moves on
create or replace function public.ai_key_used(p_owner uuid, p_user uuid, p_model text) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into ai_key_use (owner_id, user_id, day, model, n) values (p_owner, p_user, public.ai_key_day(), left(p_model, 60), 1)
    on conflict (owner_id, user_id, day, model) do update set n = ai_key_use.n + 1;
  if p_owner <> p_user then update member_ai_keys set last_pool = now() where member_id = p_owner; end if;
  delete from ai_key_use where day < public.ai_key_day() - 40;
end $$;

-- Google said no: a used quota skips the key for this model until p_until; a refused key is marked bad
create or replace function public.ai_key_skip(p_owner uuid, p_model text, p_until timestamptz, p_bad boolean) returns void
language sql security definer set search_path = public as $$
  update member_ai_keys set bad = bad or coalesce(p_bad, false),
    skip = case when p_until is null then skip else skip || jsonb_build_object(left(p_model, 60), p_until) end
  where member_id = p_owner;
$$;

do $$ declare f text; begin
  foreach f in array array['ai_key_day()', 'ai_key_try(uuid)', 'ai_key_save(uuid, text, text)', 'ai_key_drop(uuid)', 'ai_key_donate(uuid, boolean)',
    'ai_key_status(uuid)', 'ai_keys_for(uuid, text, int, int)', 'ai_key_used(uuid, uuid, text)', 'ai_key_skip(uuid, text, timestamptz, boolean)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated';
    execute 'grant execute on function public.' || f || ' to service_role';
  end loop;
end $$;

select 'עדכון 221 הותקן: מפתח Gemini אישי ותרומה למאגר' as status;
