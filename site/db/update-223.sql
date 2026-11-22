-- update-223 (משה 23.11.2026): כמה מפתחות Gemini לכל חבר, ו״לאפשר לחברים אחרים״ דלוק כברירת מחדל. בא אחרי update-221.
-- 1. member_ai_keys: שורה לכל מפתח, עם מזהה משלה (id), עד 5 מפתחות לחבר. מפתח נוסף עוזר רק כשהוא מפרויקט חדש ב-Google, כי למפתחות
--    של אותו פרויקט יש אותה מכסה. בשימוש: סבב בין המפתחות של החבר (last_used), ודילוג על מפתח שהמכסה שלו נגמרה (skip) או ש-Google דחה (bad).
-- 2. donate דלוק כברירת מחדל. מפתח נוסף מקבל את מה שהחבר כבר בחר במפתחות שלו. המתג חל על כל המפתחות של החבר יחד.
-- 3. ai_key_use נספר עכשיו לכל מפתח (key_id), כך שכל מפתח שומר 40% מהיום שלו לבעליו. הספירות הישנות (של יום או יומיים) נמחקות.
-- 4. הפונקציות מתחלפות: ai_key_save מחזיר את מזהה המפתח, ai_key_drop מנתק מפתח אחד (או את כולם), ai_key_status מחזיר רשימה,
--    ai_keys_for / ai_key_used / ai_key_skip עובדות לפי מפתח. RLS מלא כמו ב-221, רק service_role.
-- בטוח להריץ שוב. ביטול: update-223-revert.sql (חוזר למפתח אחד לחבר, ונשאר הראשון מכל חבר).

alter table public.member_ai_keys add column if not exists id uuid not null default gen_random_uuid();
alter table public.member_ai_keys add column if not exists last_used timestamptz;
alter table public.member_ai_keys alter column donate set default true;
do $$ begin
  if exists (select 1 from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
             where c.conrelid = 'public.member_ai_keys'::regclass and c.contype = 'p' and a.attname = 'member_id') then
    alter table public.member_ai_keys drop constraint member_ai_keys_pkey;
    alter table public.member_ai_keys add primary key (id);
  end if;
end $$;
create index if not exists member_ai_keys_member on public.member_ai_keys (member_id);

drop table if exists public.ai_key_use;
create table public.ai_key_use (
  key_id   uuid not null,
  owner_id uuid not null,
  user_id  uuid not null,
  day      date not null,
  model    text not null,
  n        int not null default 0,
  primary key (key_id, user_id, day, model)
);
create index if not exists ai_key_use_owner on public.ai_key_use (owner_id, day);
alter table public.ai_key_use enable row level security;
revoke all on public.ai_key_use from public, anon, authenticated;
grant select, insert, update, delete on public.ai_key_use to service_role;

drop function if exists public.ai_key_save(uuid, text, text);
drop function if exists public.ai_key_drop(uuid);
drop function if exists public.ai_keys_for(uuid, text, int, int);
drop function if exists public.ai_key_used(uuid, uuid, text);
drop function if exists public.ai_key_skip(uuid, text, timestamptz, boolean);

-- a key that Google accepted: a new secret in the Vault. The same key twice is not kept twice; more than five is refused ('too_many')
create or replace function public.ai_key_save(p_member uuid, p_key text, p_last4 text) returns text
language plpgsql security definer set search_path = public, vault as $$
declare sid uuid; nid uuid; dup uuid;
begin
  if p_member is null or coalesce(p_key, '') !~ '^[A-Za-z0-9_.\-]{30,200}$' then raise exception 'bad key'; end if;
  select k.id into dup from member_ai_keys k join vault.decrypted_secrets s on s.id = k.secret_id
    where k.member_id = p_member and s.decrypted_secret = p_key limit 1;
  if dup is not null then
    update member_ai_keys set bad = false, skip = '{}'::jsonb where id = dup;
    return 'same';
  end if;
  if (select count(*) from member_ai_keys where member_id = p_member) >= 5 then return 'too_many'; end if;
  sid := vault.create_secret(p_key, 'member-gemini-' || p_member::text || '-' || extract(epoch from clock_timestamp())::text, 'מפתח Gemini אישי של חבר (update-223)');
  insert into member_ai_keys (member_id, secret_id, last4, donate)
    values (p_member, sid, left(p_last4, 4), coalesce((select bool_or(donate) from member_ai_keys where member_id = p_member), true))
    returning id into nid;
  return nid::text;
end $$;

-- disconnect one key (p_id), or all of them (p_id null): the secrets themselves are deleted from the Vault, and the keys leave the pool at once
create or replace function public.ai_key_drop(p_member uuid, p_id uuid) returns void
language plpgsql security definer set search_path = public, vault as $$
declare sids uuid[];
begin
  select array_agg(secret_id) into sids from member_ai_keys where member_id = p_member and (p_id is null or id = p_id);
  delete from member_ai_keys where member_id = p_member and (p_id is null or id = p_id);
  if sids is not null then delete from vault.secrets where id = any(sids); end if;
end $$;

-- one switch for all the member's keys
create or replace function public.ai_key_donate(p_member uuid, p_on boolean) returns boolean
language sql security definer set search_path = public as $$
  update member_ai_keys set donate = coalesce(p_on, false) where member_id = p_member;
  select coalesce(p_on, false);
$$;

-- what the member's own page shows: his keys (the last four of each, and whether Google refuses it), the switch, and how many times others
-- used them this month (a number only). "last4" and "bad" stay for the parts that read one key
create or replace function public.ai_key_status(p_member uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with k as (select * from member_ai_keys where member_id = p_member order by at)
  select case when not exists (select 1 from k) then jsonb_build_object('on', false, 'keys', '[]'::jsonb) else jsonb_build_object(
    'on', true,
    'keys', (select jsonb_agg(jsonb_build_object('id', id, 'last4', last4, 'bad', bad) order by at) from k),
    'last4', (select last4 from k limit 1),
    'bad', (select bool_and(bad) from k),
    'donate', (select bool_or(donate) from k),
    'helped', coalesce((select sum(u.n) from ai_key_use u where u.owner_id = p_member and u.user_id <> p_member
      and u.day >= date_trunc('month', public.ai_key_day())::date), 0)) end;
$$;

-- the keys for one request: the member's own keys, in turn (the one used longest ago first), then up to three donated keys of others (the
-- one that waited longest first). Left out: a key Google refused, a key skipped for this model, a donated key used today past its share
-- (p_share), and the whole pool for a member who took his day's share from it (p_member_day)
create or replace function public.ai_keys_for(p_member uuid, p_model text, p_share int, p_member_day int)
returns table (key_id uuid, owner_id uuid, key text, own boolean)
language sql stable security definer set search_path = public, vault as $$
  with ok as (
    select k.* from member_ai_keys k
    where not k.bad and coalesce((k.skip ->> p_model)::timestamptz, '-infinity') < now()
  )
  (select k.id, k.member_id, s.decrypted_secret, true from ok k join vault.decrypted_secrets s on s.id = k.secret_id
    where k.member_id = p_member order by k.last_used nulls first)
  union all
  (select k.id, k.member_id, s.decrypted_secret, false from ok k join vault.decrypted_secrets s on s.id = k.secret_id
    where k.donate and k.member_id <> p_member
      and coalesce((select sum(u.n) from ai_key_use u where u.user_id = p_member and u.owner_id <> p_member and u.day = public.ai_key_day()), 0) < p_member_day
      and coalesce((select sum(u.n) from ai_key_use u where u.key_id = k.id and u.user_id <> k.member_id and u.model = p_model and u.day = public.ai_key_day()), 0) < p_share
    order by k.last_pool nulls first
    limit 3);
$$;

-- one call made on a key: counted, and the turn moves on (his own keys, and the pool)
create or replace function public.ai_key_used(p_key uuid, p_user uuid, p_model text) returns void
language plpgsql security definer set search_path = public as $$
declare o uuid;
begin
  select member_id into o from member_ai_keys where id = p_key;
  if o is null then return; end if;
  insert into ai_key_use (key_id, owner_id, user_id, day, model, n) values (p_key, o, p_user, public.ai_key_day(), left(p_model, 60), 1)
    on conflict (key_id, user_id, day, model) do update set n = ai_key_use.n + 1;
  update member_ai_keys set last_used = now(), last_pool = case when o <> p_user then now() else last_pool end where id = p_key;
  delete from ai_key_use where day < public.ai_key_day() - 40;
end $$;

-- Google said no: a used quota skips the key for this model until p_until; a refused key is marked bad
create or replace function public.ai_key_skip(p_key uuid, p_model text, p_until timestamptz, p_bad boolean) returns void
language sql security definer set search_path = public as $$
  update member_ai_keys set bad = bad or coalesce(p_bad, false),
    skip = case when p_until is null then skip else skip || jsonb_build_object(left(p_model, 60), p_until) end
  where id = p_key;
$$;

do $$ declare f text; begin
  foreach f in array array['ai_key_save(uuid, text, text)', 'ai_key_drop(uuid, uuid)', 'ai_key_donate(uuid, boolean)', 'ai_key_status(uuid)',
    'ai_keys_for(uuid, text, int, int)', 'ai_key_used(uuid, uuid, text)', 'ai_key_skip(uuid, text, timestamptz, boolean)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated';
    execute 'grant execute on function public.' || f || ' to service_role';
  end loop;
end $$;

select 'עדכון 223 הותקן: כמה מפתחות לחבר, והמתג דלוק כברירת מחדל' as status;
