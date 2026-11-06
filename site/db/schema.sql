-- ============================================================================
-- לדעת · the database
-- Paste the whole file into Supabase › SQL Editor › New query, and press Run.
-- It can be run again safely: everything is created only if it is missing.
--
-- The rules, enforced by the database itself (not only by the site):
--   • only approved members see anything;
--   • a private forum or chat is visible to its participants only;
--   • the management does not see private spaces on the regular site. It can read
--     them only through admin_peek(), and every such look is written in the log;
--   • credits change only on the server (purchases and AI use), never from a browser.
-- ============================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- members
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  name        text not null,
  email       text not null unique,
  title       text default '',
  bio         text default '',
  background  text default '',
  photo_url   text,
  is_admin    boolean not null default false,
  is_inner    boolean not null default false,   -- the inner circle; shown nowhere
  prefs       jsonb not null default '{"tagMail": true, "weekly": true, "freq": "day"}',
  joined_at   timestamptz not null default now()
);

-- applications to join, by recommendation or by invitation
create table if not exists public.applications (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  email       text not null,
  title       text default '',
  bio         text not null,
  background  text default '',
  photo_url   text,
  prefs       jsonb not null default '{}',
  status      text not null default 'pending' check (status in ('pending','paused','declined','approved')),
  invite_id   uuid,
  created_at  timestamptz not null default now(),
  decided_at  timestamptz,
  decided_by  uuid references public.profiles(id)
);
create unique index if not exists applications_open_email on public.applications (lower(email)) where status <> 'declined';

create table if not exists public.app_recommenders (
  app_id      uuid references public.applications(id) on delete cascade,
  member_id   uuid references public.profiles(id) on delete cascade,
  status      text not null default 'pending' check (status in ('pending','yes','no')),
  strengths   text, weaknesses text, fit text, note text,
  answered_at timestamptz,
  primary key (app_id, member_id)
);

create table if not exists public.invitations (
  id          uuid primary key default gen_random_uuid(),
  email       text not null,
  note        text default '',
  invited_by  uuid not null references public.profiles(id),
  status      text not null default 'sent' check (status in ('sent','used','cancelled')),
  app_id      uuid references public.applications(id),
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- forums, chats and their content
-- ---------------------------------------------------------------------------
create table if not exists public.spaces (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('forum','chat')),
  is_public   boolean not null default false,
  slug        text unique,                      -- 'general' and 'lobby' for the two open spaces
  name        text default '',
  owner       uuid references public.profiles(id),
  fixed       boolean not null default false,   -- the inner circle's chat
  ai_enabled  boolean not null default true,
  created_at  timestamptz not null default now()
);

create table if not exists public.space_members (
  space_id    uuid references public.spaces(id) on delete cascade,
  member_id   uuid references public.profiles(id) on delete cascade,
  added_at    timestamptz not null default now(),
  primary key (space_id, member_id)
);

create table if not exists public.categories (
  name        text primary key,
  sort        int not null default 0
);

create table if not exists public.threads (
  id          uuid primary key default gen_random_uuid(),
  space_id    uuid not null references public.spaces(id) on delete cascade,
  kind        text not null default 'thread' check (kind in ('thread','article')),
  title       text not null,
  abstract    text,
  author      uuid not null references public.profiles(id),
  pinned      boolean not null default false,
  tags        text[] not null default '{}',
  views       int not null default 0,
  created_at  timestamptz not null default now()
);

-- one table for forum posts and chat messages; a chat message has no thread
create table if not exists public.posts (
  id          uuid primary key default gen_random_uuid(),
  space_id    uuid not null references public.spaces(id) on delete cascade,
  thread_id   uuid references public.threads(id) on delete cascade,
  author      uuid references public.profiles(id),        -- null for the AI representative
  by_ai       boolean not null default false,
  asked_by    uuid references public.profiles(id),        -- who asked the AI to write it
  text        text not null default '',
  reply_to    uuid references public.posts(id) on delete set null,
  quote       jsonb,
  sources     jsonb not null default '[]',
  files       jsonb not null default '[]',
  poll        jsonb,
  mentions    uuid[] not null default '{}',
  forwarded   jsonb,
  edited_at   timestamptz,
  deleted     boolean not null default false,
  deleted_by  uuid references public.profiles(id),
  created_at  timestamptz not null default now()
);
create index if not exists posts_space_time on public.posts (space_id, created_at);
create index if not exists posts_thread_time on public.posts (thread_id, created_at);

create table if not exists public.reactions (
  post_id     uuid references public.posts(id) on delete cascade,
  member_id   uuid references public.profiles(id) on delete cascade,
  emoji       text not null,
  created_at  timestamptz not null default now(),
  primary key (post_id, member_id, emoji)
);

create table if not exists public.poll_votes (
  post_id     uuid references public.posts(id) on delete cascade,
  member_id   uuid references public.profiles(id) on delete cascade,
  option_no   int not null,
  primary key (post_id, member_id)
);

create table if not exists public.reports (
  post_id     uuid references public.posts(id) on delete cascade,
  member_id   uuid references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (post_id, member_id)
);

-- what each member has read, and which threads each follows
create table if not exists public.reads (
  member_id   uuid references public.profiles(id) on delete cascade,
  key         text not null,                      -- 't:<thread id>' or 's:<space id>'
  read_at     timestamptz not null default now(),
  primary key (member_id, key)
);
create table if not exists public.follows (
  member_id   uuid references public.profiles(id) on delete cascade,
  thread_id   uuid references public.threads(id) on delete cascade,
  following   boolean not null default true,      -- false: chose to stop, do not follow again automatically
  primary key (member_id, thread_id)
);

-- notifications: likes, tags, replies, invitations, followed threads, meetings
create table if not exists public.notifications (
  id          uuid primary key default gen_random_uuid(),
  to_member   uuid not null references public.profiles(id) on delete cascade,
  kind        text not null,
  text        text not null,
  target      jsonb not null default '{}',
  popped      boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists notifications_member on public.notifications (to_member, created_at desc);

-- ---------------------------------------------------------------------------
-- meetings, chavruta, contact with the management
-- ---------------------------------------------------------------------------
create table if not exists public.events (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  starts_at   timestamptz not null,
  place       text not null,
  description text default '',
  created_by  uuid not null references public.profiles(id),
  created_at  timestamptz not null default now()
);
create table if not exists public.event_answers (
  event_id    uuid references public.events(id) on delete cascade,
  member_id   uuid references public.profiles(id) on delete cascade,
  answer      text not null check (answer in ('going','maybe','not')),
  asked_again boolean not null default false,
  primary key (event_id, member_id)
);

create table if not exists public.chavruta (
  id          uuid primary key default gen_random_uuid(),
  created_by  uuid not null references public.profiles(id) on delete cascade,
  topic       text not null,
  when_text   text not null,
  mode        text not null,
  style       text not null,
  note        text default '',
  created_at  timestamptz not null default now()
);

create table if not exists public.contacts (
  id          uuid primary key default gen_random_uuid(),
  created_by  uuid not null references public.profiles(id) on delete cascade,
  type        text not null check (type in ('bug','request','idea','other')),
  subject     text default '',
  text        text not null,
  status      text not null default 'new' check (status in ('new','done')),
  handled_at  timestamptz,
  handled_by  uuid references public.profiles(id),
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- the management: log, site texts, AI settings, credits
-- ---------------------------------------------------------------------------
create table if not exists public.admin_log (
  id          bigint generated always as identity primary key,
  by_member   uuid references public.profiles(id),
  text        text not null,
  created_at  timestamptz not null default now()
);

create table if not exists public.site_texts (
  key         text primary key,
  value       text not null
);

create table if not exists public.settings (
  key         text primary key,                   -- 'ai', 'billing', 'inner_name'
  value       jsonb not null
);

create table if not exists public.ai_guides (
  id          uuid primary key default gen_random_uuid(),
  scope       text not null default 'all',        -- 'all' or a space id
  text        text not null,
  learned     boolean not null default false,
  author      uuid references public.profiles(id),
  created_at  timestamptz not null default now()
);
create table if not exists public.ai_proposals (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('guide','idea')),
  scope       text not null default 'all',
  text        text not null,
  reason      text default '',
  created_at  timestamptz not null default now()
);
create table if not exists public.ai_ideas (
  id          uuid primary key default gen_random_uuid(),
  text        text not null,
  reason      text default '',
  sent_at     timestamptz,
  created_at  timestamptz not null default now()
);

create table if not exists public.credit_balances (
  member_id   uuid primary key references public.profiles(id) on delete cascade,
  balance     int not null default 0
);
create table if not exists public.purchases (
  id          uuid primary key default gen_random_uuid(),
  member_id   uuid not null references public.profiles(id),
  credits     int not null,
  amount_ils  numeric(10,2) not null,
  provider_ref text,                               -- the payment provider's transaction id
  created_at  timestamptz not null default now()
);
create table if not exists public.ai_usage (
  id          uuid primary key default gen_random_uuid(),
  member_id   uuid not null references public.profiles(id),
  kind        text not null,
  credits     int not null,
  cost_usd    numeric(12,6) not null,
  input_tokens int, output_tokens int,
  created_at  timestamptz not null default now()
);

-- ===========================================================================
-- helpers used by the access rules
-- ===========================================================================
create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid());
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from profiles where id = auth.uid()), false);
$$;

-- a space is visible to its participants; an open space to every member.
-- note: being in the management gives no access here, on purpose.
create or replace function public.can_see_space(s uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_member() and exists (
    select 1 from spaces sp
    where sp.id = s and (
      sp.is_public
      or exists (select 1 from space_members m where m.space_id = sp.id and m.member_id = auth.uid())
      or (sp.fixed and exists (select 1 from profiles p where p.id = auth.uid() and p.is_inner))
    ));
$$;

-- ===========================================================================
-- access rules (row level security)
-- ===========================================================================
do $$ declare t text; begin
  foreach t in array array['profiles','applications','app_recommenders','invitations','spaces','space_members','categories',
    'threads','posts','reactions','poll_votes','reports','reads','follows','notifications','events','event_answers','chavruta',
    'contacts','admin_log','site_texts','settings','ai_guides','ai_proposals','ai_ideas','credit_balances','purchases','ai_usage']
  loop execute format('alter table public.%I enable row level security', t); end loop;
end $$;

-- a policy is dropped first so the file can be run again
create or replace function pg_temp.policy(tbl text, name text, body text) returns void language plpgsql as $$
begin
  execute format('drop policy if exists %I on public.%I', name, tbl);
  execute format('create policy %I on public.%I %s', name, tbl, body);
end $$;

-- members
select pg_temp.policy('profiles', 'members see members', 'for select using (public.is_member())');
select pg_temp.policy('profiles', 'edit own profile', 'for update using (id = auth.uid()) with check (id = auth.uid())');
select pg_temp.policy('profiles', 'management edits members', 'for update using (public.is_admin())');

-- applications: anyone may apply; recommenders see the ones that name them; the management sees all
select pg_temp.policy('applications', 'anyone applies', 'for insert with check (status = ''pending'')');
select pg_temp.policy('applications', 'management reads applications', 'for select using (public.is_admin() or exists (select 1 from public.app_recommenders r where r.app_id = id and r.member_id = auth.uid()))');
select pg_temp.policy('applications', 'management decides', 'for update using (public.is_admin())');
select pg_temp.policy('app_recommenders', 'applicant names recommenders', 'for insert with check (status = ''pending'')');
select pg_temp.policy('app_recommenders', 'recommender and management read', 'for select using (member_id = auth.uid() or public.is_admin())');
select pg_temp.policy('app_recommenders', 'recommender answers', 'for update using (member_id = auth.uid()) with check (member_id = auth.uid())');
select pg_temp.policy('invitations', 'management invites', 'for all using (public.is_admin()) with check (public.is_admin())');

-- spaces
select pg_temp.policy('spaces', 'see own spaces', 'for select using (public.can_see_space(id))');
select pg_temp.policy('spaces', 'open a private space', 'for insert with check (public.is_member() and owner = auth.uid() and not is_public and not fixed)');
select pg_temp.policy('spaces', 'owner renames', 'for update using (owner = auth.uid())');
select pg_temp.policy('space_members', 'see who is in my spaces', 'for select using (public.can_see_space(space_id))');
select pg_temp.policy('space_members', 'owner invites', 'for insert with check (exists (select 1 from public.spaces s where s.id = space_id and s.owner = auth.uid()))');
select pg_temp.policy('categories', 'members read tags', 'for select using (public.is_member())');
select pg_temp.policy('categories', 'management edits tags', 'for all using (public.is_admin()) with check (public.is_admin())');

-- threads and posts follow the space they are in
select pg_temp.policy('threads', 'see threads', 'for select using (public.can_see_space(space_id))');
select pg_temp.policy('threads', 'open a thread', 'for insert with check (author = auth.uid() and public.can_see_space(space_id))');
select pg_temp.policy('threads', 'author or management edits', 'for update using (public.can_see_space(space_id) and (author = auth.uid() or public.is_admin()))');
select pg_temp.policy('posts', 'see posts', 'for select using (public.can_see_space(space_id))');
select pg_temp.policy('posts', 'write a post', 'for insert with check (author = auth.uid() and not by_ai and public.can_see_space(space_id))');
select pg_temp.policy('posts', 'edit or delete own post', 'for update using (author = auth.uid() and public.can_see_space(space_id))');
select pg_temp.policy('posts', 'management removes posts', 'for update using (public.is_admin() and public.can_see_space(space_id))');
select pg_temp.policy('reactions', 'see reactions', 'for select using (exists (select 1 from public.posts p where p.id = post_id and public.can_see_space(p.space_id)))');
select pg_temp.policy('reactions', 'react', 'for insert with check (member_id = auth.uid() and exists (select 1 from public.posts p where p.id = post_id and public.can_see_space(p.space_id)))');
select pg_temp.policy('reactions', 'take back a reaction', 'for delete using (member_id = auth.uid())');
select pg_temp.policy('poll_votes', 'see votes', 'for select using (exists (select 1 from public.posts p where p.id = post_id and public.can_see_space(p.space_id)))');
select pg_temp.policy('poll_votes', 'vote', 'for all using (member_id = auth.uid()) with check (member_id = auth.uid())');
select pg_temp.policy('reports', 'report a post', 'for insert with check (member_id = auth.uid())');
select pg_temp.policy('reports', 'management sees reports', 'for select using (public.is_admin())');
select pg_temp.policy('reports', 'management closes reports', 'for delete using (public.is_admin())');

-- personal rows: each member sees and changes only their own
select pg_temp.policy('reads', 'own reads', 'for all using (member_id = auth.uid()) with check (member_id = auth.uid())');
select pg_temp.policy('follows', 'own follows', 'for all using (member_id = auth.uid()) with check (member_id = auth.uid())');
select pg_temp.policy('notifications', 'own notifications', 'for select using (to_member = auth.uid())');
select pg_temp.policy('notifications', 'mark own notifications', 'for update using (to_member = auth.uid())');
select pg_temp.policy('notifications', 'members notify members', 'for insert with check (public.is_member())');

-- meetings, chavruta, contact
select pg_temp.policy('events', 'members see meetings', 'for select using (public.is_member())');
select pg_temp.policy('events', 'members open meetings', 'for insert with check (created_by = auth.uid())');
select pg_temp.policy('events', 'opener or management deletes', 'for delete using (created_by = auth.uid() or public.is_admin())');
select pg_temp.policy('event_answers', 'members see answers', 'for select using (public.is_member())');
select pg_temp.policy('event_answers', 'own answer', 'for all using (member_id = auth.uid()) with check (member_id = auth.uid())');
select pg_temp.policy('chavruta', 'members see the board', 'for select using (public.is_member())');
select pg_temp.policy('chavruta', 'own requests', 'for all using (created_by = auth.uid()) with check (created_by = auth.uid())');
select pg_temp.policy('contacts', 'write to the management', 'for insert with check (created_by = auth.uid())');
select pg_temp.policy('contacts', 'own contacts and management', 'for select using (created_by = auth.uid() or public.is_admin())');
select pg_temp.policy('contacts', 'management handles', 'for update using (public.is_admin())');

-- the management's own tables
select pg_temp.policy('admin_log', 'management reads the log', 'for select using (public.is_admin())');
select pg_temp.policy('admin_log', 'management writes the log', 'for insert with check (public.is_admin() and by_member = auth.uid())');
select pg_temp.policy('site_texts', 'everyone reads site texts', 'for select using (true)');
select pg_temp.policy('site_texts', 'management edits site texts', 'for all using (public.is_admin()) with check (public.is_admin())');
select pg_temp.policy('settings', 'members read settings', 'for select using (public.is_member())');
select pg_temp.policy('settings', 'management edits settings', 'for all using (public.is_admin()) with check (public.is_admin())');
select pg_temp.policy('ai_guides', 'management only', 'for all using (public.is_admin()) with check (public.is_admin())');
select pg_temp.policy('ai_proposals', 'management only', 'for all using (public.is_admin()) with check (public.is_admin())');
select pg_temp.policy('ai_ideas', 'management only', 'for all using (public.is_admin()) with check (public.is_admin())');

-- credits: read your own; the management reads all; nobody writes from the browser
select pg_temp.policy('credit_balances', 'own balance', 'for select using (member_id = auth.uid() or public.is_admin())');
select pg_temp.policy('purchases', 'own purchases', 'for select using (member_id = auth.uid() or public.is_admin())');
select pg_temp.policy('ai_usage', 'own usage', 'for select using (member_id = auth.uid() or public.is_admin())');

-- ===========================================================================
-- server functions
-- ===========================================================================

-- joining: only an approved applicant can create an account, with the email they applied with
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
drop trigger if exists on_new_account on auth.users;
create trigger on_new_account after insert on auth.users for each row execute function public.on_new_account();

-- only the management may change who is in the management or in the inner circle
create or replace function public.guard_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.is_admin is distinct from old.is_admin or new.is_inner is distinct from old.is_inner or new.email is distinct from old.email)
     and not public.is_admin() and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    raise exception 'רק הנהלת בית המדרש יכולה לשנות את זה';
  end if;
  return new;
end $$;
drop trigger if exists guard_profile on public.profiles;
create trigger guard_profile before update on public.profiles for each row execute function public.guard_profile();

-- the status of an application, for the entry page (only the status, nothing else)
create or replace function public.application_status(applicant_email text) returns text
language sql stable security definer set search_path = public as $$
  select status from applications where lower(email) = lower(applicant_email) order by created_at desc limit 1;
$$;
grant execute on function public.application_status(text) to anon, authenticated;

-- the management looks at a private space without taking part; every look is logged
create or replace function public.admin_peek(s uuid)
returns table (post_id uuid, thread_id uuid, thread_title text, author_name text, text text, deleted boolean, created_at timestamptz)
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'הנהלת בית המדרש בלבד'; end if;
  insert into admin_log (by_member, text)
    select auth.uid(), 'צפה במרחב הפרטי ״' || coalesce(nullif(sp.name,''), 'שיחה פרטית') || '״' from spaces sp where sp.id = s;
  return query
    select p.id, p.thread_id, t.title, coalesce(pr.name, 'נציג ה-AI'), p.text, p.deleted, p.created_at
    from posts p left join threads t on t.id = p.thread_id left join profiles pr on pr.id = p.author
    where p.space_id = s order by p.created_at;
end $$;
grant execute on function public.admin_peek(uuid) to authenticated;

-- the list of private spaces for the management: names, participants and counts, no content
create or replace function public.admin_spaces()
returns table (space_id uuid, kind text, name text, members int, messages int, last_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'הנהלת בית המדרש בלבד'; end if;
  return query
    select sp.id, sp.kind, sp.name,
      (select count(*)::int from space_members m where m.space_id = sp.id),
      (select count(*)::int from posts p where p.space_id = sp.id),
      (select max(p.created_at) from posts p where p.space_id = sp.id)
    from spaces sp where not sp.is_public order by 6 desc nulls last;
end $$;
grant execute on function public.admin_spaces() to authenticated;

-- ===========================================================================
-- starting content
-- ===========================================================================
insert into public.categories (name, sort) values
  ('מקרא',1), ('סוגיות',2), ('הלכה',3), ('מחשבה',4), ('מועדים',5), ('אקטואליה',6), ('כללי',7)
on conflict do nothing;

insert into public.spaces (kind, is_public, slug, name) values
  ('forum', true, 'general', 'פורום'),
  ('chat',  true, 'lobby',   'צ''אט בית המדרש')
on conflict (slug) do nothing;

insert into public.spaces (kind, is_public, name, fixed)
  select 'chat', false, 'החברים', true
  where not exists (select 1 from public.spaces where fixed);

insert into public.settings (key, value) values
  ('billing', '{"model": "sonnet", "fx": 3.7, "margin": 10, "agorot": 1}'),
  ('ai', '{"enabled": true, "name": "נציג ה-AI", "allowPublic": true}')
on conflict do nothing;
