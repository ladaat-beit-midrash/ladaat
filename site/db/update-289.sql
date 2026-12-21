-- update-289 (Moshe 20.12.2026: "ספריית בירורים. כשדיון מגיע למיצוי, העוזר מכין סיכום, והפותח מאשר אותו. הסיכום נכנס למדף לפי תחום:
-- הלכה, מחשבה ועבודת ה׳"). A discussion of the open forum that went quiet for some days, after at least three members and six messages,
-- gets ONE quiet offer to its opener: "לסכם את הבירור לספרייה?" (in the bell, and in the discussion for him alone). An opener who is not
-- active (21 days with no reading, or removed) is not asked: the offer goes to Moshe's account (beirur_owners). On "כן", the free Gemini
-- (the function "ai", kind beirur) writes a DRAFT from what was written in that public discussion only: the question, the views, the
-- sources mentioned there, where the discussion reached. No ruling. No names. The opener (or the management) edits and approves it; only an
-- APPROVED summary is read by the members, on the shelf "ספריית הבירורים" (halacha / machshava / avoda), each with a link to the full
-- discussion. The domain is chosen from the tags, and can be changed.
--   beirur_library          one row for each discussion: offered, declined, draft or approved (members read only approved ones,
--                           of a discussion that is still in an open place; the opener and the management read the rest of their own)
--   beirur_owners           whose account takes the offers of an opener who is not active (the server only; no member reads it)
--   beirur_place_ok()       the place rule: a discussion of an open forum; never closed, married-only, a circle, closed or married tag, pinned, deleted
--   beirur_offer_call()     the daily run (pg_cron), once a day at 11:00 Israel time, not on Shabbat and Yom Tov
--   beirur_draft_claim / beirur_draft_save / beirur_draft_release   the server only (service_role: the function "ai", after it checked the member's own token)
--   beirur_edit / beirur_approve / beirur_withdraw / beirur_decline / beirur_domain   the opener or the management, on a place that passes the rule
-- Off with settings.ai.features.beirur.on = false (or the whole AI off). Revert: update-289-revert.sql
-- privacy: ההצעה נשלחת רק לפותח הדיון (או לחשבון של משה); הדיון נבחר רק אם beirur_place_ok (פורום פתוח, לא נשואים, תגית סגורה, חוג, מוצמד או נמחק), והמדף נקרא רק כשהכלל הזה מתקיים גם ברגע הקריאה (עוד member_sees_space ו-thread_open_to אינם נחוצים: אין כאן מקום פרטי כלל)
-- privacy-test: site/tools/tests/privacy-leaks.js, beirurim() (הצעה ומדף ממקומות סגורים, טיוטה של אחר, אורח), ובדיקות SQL 289 ב-site/tools/staging/sql-tests.js
-- privacy-review: אבטחה ופרטיות, 21.12.2026 (ענף claude/beirurim-security-review). נבדק: חבר קורא רק סיכום מאושר, ורק מדיון שעדיין בפורום פתוח (סגור, נשואים, תגית סגורה, חוג, מוצמד, נמחק, וגם דיון שהפך לסגור או נמחק אחרי האישור); הטיוטה נשלפת רק מהודעות חיות של חברים בדיון עצמו; אין שמות; כל פונקציית security definer בודקת הרשאה או סגורה ל-service_role; RLS ו-grant בשתי הטבלאות; קובץ ההחזרה. תוקן: (1) חבר קרא בסיכום מאושר גם owner_route, offered_to, approved_by, edited_by, model ו-posts_seen, ומהם אפשר לדעת שהפותח לא היה פעיל 21 יום, ולכן grant לפי עמודות המדף בלבד; (2) beirur_approve נחסם כשהודעה נמחקה או הוסתרה אחרי כתיבת הטיוטה. בדיקות: sql-tests 289 (כולן עוברות, כולל החזרה והרצה כפולה), privacy-leaks.js --api (אין דליפה), וקריאה דרך ה-REST כחבר רגיל. דוח: משרד/מנהל/מסירות-עובדים-15-12/אבטחה-בירורים.md

create table if not exists public.beirur_owners (
  member_id uuid primary key references public.profiles(id) on delete cascade,
  sort      int not null default 0
);
alter table public.beirur_owners enable row level security;
revoke all on public.beirur_owners from anon, authenticated;

-- the two accounts of Moshe (the same two as in update-273); on a site that does not have them (the staging project) the table stays empty
insert into public.beirur_owners (member_id, sort)
select p.id, case p.id when '162a8d58-2614-47a8-a261-f93652c0f8a5'::uuid then 0 else 1 end
from public.profiles p where p.id in ('162a8d58-2614-47a8-a261-f93652c0f8a5'::uuid, '50d832e4-4cbe-47dd-9482-544e40d8c7e4'::uuid)
on conflict do nothing;

create table if not exists public.beirur_library (
  thread_id    uuid primary key references public.threads(id) on delete cascade,
  space_id     uuid not null references public.spaces(id) on delete cascade,   -- for the link to the full discussion
  state        text not null check (state in ('offered', 'declined', 'draft', 'approved')),
  offered_to   uuid references public.profiles(id) on delete set null,         -- who was asked (the opener, or Moshe's account)
  owner_route  boolean not null default false,                                 -- true: the opener was not active
  offered_at   timestamptz not null default now(),
  posts_seen   int not null default 0,
  domain       text check (domain is null or domain in ('halacha', 'machshava', 'avoda')),
  data         jsonb,                                                          -- {title, question, methods:[{name,text}], sources:[text], reached}
  model        text,
  drafting_at  timestamptz,                                                    -- a draft being written now (one at a time)
  drafted_at   timestamptz,
  edited_by    uuid references public.profiles(id) on delete set null,
  edited_at    timestamptz,
  approved_by  uuid references public.profiles(id) on delete set null,
  approved_at  timestamptz
);
create index if not exists beirur_library_state on public.beirur_library (state, approved_at desc);
create index if not exists beirur_library_offered_to on public.beirur_library (offered_to, offered_at desc);
alter table public.beirur_library enable row level security;
revoke all on public.beirur_library from anon, authenticated;
-- a member reads only the columns of the shelf. Who was asked, whether the opener was active (owner_route), who edited and approved, the model
-- and the counts stay out of his reach: on an approved row every member may read, they would say that the opener had not read for 21 days
-- (privacy review 21.12). The reading rule below still uses offered_to: a policy is not subject to the column grant
grant select (thread_id, space_id, state, domain, data, approved_at) on public.beirur_library to authenticated;
-- a member who is view-only (update-275) writes nothing here either (the functions below write for him, and are refused at once)
drop trigger if exists a_guard_read_only on public.beirur_library;
create trigger a_guard_read_only before insert or update or delete on public.beirur_library for each statement execute function public.guard_read_only();

-- the place rule, in one place: used by the offer, by every write, and by the reading rule below (a discussion that later gets a closed or
-- married tag, or moves to a closed place, drops out of the shelf at once)
create or replace function public.beirur_place_ok(p_thread uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from threads t join spaces sp on sp.id = t.space_id
    where t.id = p_thread and t.deleted_at is null and t.kind = 'thread' and not t.pinned
      and sp.kind = 'forum' and sp.is_public and not sp.fixed and not coalesce(sp.married_only, false)
      and sp.circle is null and not coalesce((to_jsonb(sp) ->> 'circle_sub')::boolean, false) and sp.deleted_at is null
      and not public.tags_married(t.tags)
      and not exists (select 1 from categories c where c.name = any(coalesce(t.tags, '{}')) and (c.restricted or c.married_only)));
$$;
revoke all on function public.beirur_place_ok(uuid) from public, anon;
grant execute on function public.beirur_place_ok(uuid) to authenticated, service_role;

-- the opener of the discussion, or the management
create or replace function public.beirur_can(p_thread uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select (select auth.uid()) is not null and public.is_member()
    and (public.is_admin() or exists (select 1 from threads t where t.id = p_thread and t.author = (select auth.uid())));
$$;
revoke all on function public.beirur_can(uuid) from public, anon;
grant execute on function public.beirur_can(uuid) to authenticated;

drop policy if exists "members read the shelf, the opener and the management read their own" on public.beirur_library;
create policy "members read the shelf, the opener and the management read their own" on public.beirur_library for select to authenticated
  using ((select public.is_member()) and public.beirur_place_ok(thread_id)
    -- and the discussion itself is one this member reads (the reading rules of threads, as the invoker): whoever may not read it reads nothing of its summary
    and exists (select 1 from public.threads t where t.id = beirur_library.thread_id)
    and (state = 'approved' or offered_to = (select auth.uid()) or public.beirur_can(thread_id)));

-- the domain, from the tags (null: the tags do not say, and the draft's own guess is used)
create or replace function public.beirur_tag_domain(t text[]) returns text
language sql immutable set search_path = public as $$
  select case
    when exists (select 1 from unnest(coalesce(t, '{}')) x where x like '%הלכ%') then 'halacha'
    when exists (select 1 from unnest(coalesce(t, '{}')) x where x like '%עבודת%' or x like '%תפיל%' or x like '%מוסר%' or x like '%יראה%' or x like '%מידות%' or x like '%חסידות%') then 'avoda'
    when exists (select 1 from unnest(coalesce(t, '{}')) x where x like '%מחשבה%' or x like '%השקפ%' or x like '%אמונ%' or x like '%מקרא%') then 'machshava'
    else null end;
$$;
revoke all on function public.beirur_tag_domain(text[]) from public, anon;
grant execute on function public.beirur_tag_domain(text[]) to authenticated, service_role;

-- the shape of a summary: only these five fields, and sizes that fit a page
create or replace function public.beirur_data_ok(d jsonb) returns boolean
language plpgsql immutable set search_path = public as $$
declare m jsonb;
begin
  if d is null then return true; end if;
  if jsonb_typeof(d) <> 'object' or pg_column_size(d) > 16000 then return false; end if;
  if exists (select 1 from jsonb_object_keys(d) k where k not in ('title', 'question', 'methods', 'sources', 'reached')) then return false; end if;
  if jsonb_typeof(d -> 'title') is distinct from 'string' or char_length(d ->> 'title') > 200 then return false; end if;
  if jsonb_typeof(d -> 'question') is distinct from 'string' or char_length(d ->> 'question') > 600 then return false; end if;
  if jsonb_typeof(d -> 'reached') is distinct from 'string' or char_length(d ->> 'reached') > 2500 then return false; end if;
  if jsonb_typeof(d -> 'methods') is distinct from 'array' or jsonb_array_length(d -> 'methods') > 8 then return false; end if;
  for m in select * from jsonb_array_elements(d -> 'methods') loop
    if jsonb_typeof(m) <> 'object' or exists (select 1 from jsonb_object_keys(m) k where k not in ('name', 'text')) then return false; end if;
    if jsonb_typeof(m -> 'name') is distinct from 'string' or char_length(m ->> 'name') > 120 then return false; end if;
    if jsonb_typeof(m -> 'text') is distinct from 'string' or char_length(m ->> 'text') > 900 then return false; end if;
  end loop;
  if jsonb_typeof(d -> 'sources') is distinct from 'array' or jsonb_array_length(d -> 'sources') > 20 then return false; end if;
  for m in select * from jsonb_array_elements(d -> 'sources') loop
    if jsonb_typeof(m) <> 'string' or char_length(m #>> '{}') > 200 then return false; end if;
  end loop;
  return true;
end $$;
revoke all on function public.beirur_data_ok(jsonb) from public, anon;
grant execute on function public.beirur_data_ok(jsonb) to authenticated, service_role;

-- ---------- the offer (pure rule, no AI, no cost) ----------
-- A discussion is due when: it passes the place rule, at least three different members wrote in it (six messages or more, not counting
-- the AI, deleted or hidden ones), its last message is 4 to 30 days old, and it has no row here yet (so it is offered ONCE, ever).
-- To an active opener (read within 21 days, not removed, not read-only): one new offer a week at most. Otherwise to Moshe's account: one a day.
create or replace function public.beirur_offer_run(p_max int default 3) returns int
language plpgsql security definer set search_path = public as $$
declare n int := 0; r record; owner uuid; tgt uuid; via boolean;
begin
  owner := coalesce(
    (select o.member_id from beirur_owners o join profiles p on p.id = o.member_id where p.removed_at is null order by o.sort limit 1),
    (select p.id from profiles p where p.is_admin and p.removed_at is null order by p.joined_at limit 1));
  for r in
    select s.id, s.title, s.space_id, s.author, s.n,
      (exists (select 1 from member_days d where d.member_id = s.author and d.day >= (now() at time zone 'Asia/Jerusalem')::date - 21)
        and exists (select 1 from profiles pr where pr.id = s.author and pr.removed_at is null and not pr.read_only)) as active
    from (
      select t.id, t.title, t.space_id, t.author, count(*) as n, count(distinct p.author) as writers, max(p.created_at) as last_at
      from threads t join posts p on p.thread_id = t.id
      where public.beirur_place_ok(t.id) and not p.deleted and not p.by_ai and p.hidden_at is null and p.author is not null
        and not exists (select 1 from beirur_library b where b.thread_id = t.id)
      group by t.id, t.title, t.space_id, t.author
    ) s
    where s.writers >= 3 and s.n >= 6 and s.last_at <= now() - interval '4 days' and s.last_at >= now() - interval '30 days'
    order by s.last_at desc
  loop
    exit when n >= greatest(1, least(coalesce(p_max, 3), 10));
    via := not r.active;
    tgt := case when via then owner else r.author end;
    continue when tgt is null;
    if via then
      -- Moshe's account: one a day
      continue when exists (select 1 from beirur_library b where b.owner_route and b.offered_at > now() - interval '20 hours');
    else
      -- an active opener: one a week
      continue when exists (select 1 from beirur_library b where b.offered_to = tgt and not b.owner_route and b.offered_at > now() - interval '7 days');
    end if;
    insert into beirur_library (thread_id, space_id, state, offered_to, owner_route, posts_seen)
      values (r.id, r.space_id, 'offered', tgt, via, r.n) on conflict (thread_id) do nothing;
    continue when not found;
    insert into notifications (to_member, kind, text, target)
      values (tgt, 'beirur',
        case when via then 'הפותח לא פעיל כבר זמן. לסכם את הבירור ״' || left(r.title, 80) || '״ לספרייה?'
             else 'לסכם את הבירור ״' || left(r.title, 80) || '״ לספרייה?' end,
        jsonb_build_object('s', r.space_id, 't', r.id));
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.beirur_offer_run(int) from public, anon, authenticated;
grant execute on function public.beirur_offer_run(int) to service_role;

create or replace function public.beirur_offer_call() returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.is_quiet() then return; end if;   -- not on Shabbat and Yom Tov
  if coalesce((select value->'features'->'beirur'->>'on' from settings where key = 'ai'), 'true') = 'false' then return; end if;
  if coalesce((select value->>'enabled' from settings where key = 'ai'), 'true') = 'false' then return; end if;
  perform public.beirur_offer_run(3);
end $$;
revoke all on function public.beirur_offer_call() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    -- once a day at 11:00 Israel time (08:00/09:00 UTC, winter and summer)
    perform cron.schedule('ladaat-beirur-offer', '0 8,9 * * *', $c$select public.beirur_offer_call() where public.israel_hour() = 11$c$);
  end if;
end $$;

-- ---------- the draft (service_role only: the function "ai", kind beirur, after the member pressed "כן" and the function checked his token) ----------
-- claims the draft for one member (the opener or the management) and gives the discussion's own messages: the live ones, written by members
create or replace function public.beirur_draft_claim(p_thread uuid, p_member uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b beirur_library; t threads; r jsonb;
begin
  select * into t from threads where id = p_thread;
  if not found then return jsonb_build_object('error', 'gone'); end if;
  if not exists (select 1 from profiles pr where pr.id = p_member and pr.removed_at is null and not pr.read_only
      and (pr.is_admin or pr.id = t.author)) then return jsonb_build_object('error', 'not_allowed'); end if;
  if not public.beirur_place_ok(p_thread) then return jsonb_build_object('error', 'place'); end if;
  select * into b from beirur_library where thread_id = p_thread for update;
  if not found or b.state not in ('offered', 'draft') then return jsonb_build_object('error', 'state'); end if;
  if b.drafting_at is not null and b.drafting_at > now() - interval '3 minutes' then return jsonb_build_object('error', 'busy'); end if;
  if b.state = 'draft' and b.drafted_at is not null and b.drafted_at > now() - interval '1 minute' then return jsonb_build_object('error', 'soon'); end if;
  update beirur_library set drafting_at = now() where thread_id = p_thread;
  select jsonb_build_object('title', t.title, 'tags', coalesce(to_jsonb(t.tags), '[]'::jsonb), 'domain', public.beirur_tag_domain(t.tags), 'n', c.n,
    'posts', coalesce(c.posts, '[]'::jsonb)) into r
  from (select count(*) as n, (select jsonb_agg(x order by x ->> 'at') from (
      select jsonb_build_object('author', p.author, 'text', left(p.text, 1500), 'at', p.created_at) x
      from posts p where p.thread_id = p_thread and not p.deleted and not p.by_ai and p.hidden_at is null and p.author is not null
      order by p.created_at desc limit 120) z) as posts
    from posts p where p.thread_id = p_thread and not p.deleted and not p.by_ai and p.hidden_at is null and p.author is not null) c;
  return r;
end $$;
revoke all on function public.beirur_draft_claim(uuid, uuid) from public, anon, authenticated;
grant execute on function public.beirur_draft_claim(uuid, uuid) to service_role;

create or replace function public.beirur_draft_save(p_thread uuid, p_data jsonb, p_domain text, p_model text, p_posts int) returns boolean
language plpgsql security definer set search_path = public as $$
declare dom text;
begin
  if p_data is null or not public.beirur_data_ok(p_data) then return false; end if;
  if not public.beirur_place_ok(p_thread) then return false; end if;
  -- the tags decide; the model's own guess only where they do not say
  dom := coalesce(public.beirur_tag_domain((select tags from threads where id = p_thread)),
    case when p_domain in ('halacha', 'machshava', 'avoda') then p_domain else 'machshava' end);
  update beirur_library set state = 'draft', data = p_data, domain = dom, model = left(p_model, 60), drafted_at = now(), drafting_at = null,
      posts_seen = greatest(0, coalesce(p_posts, posts_seen))
    where thread_id = p_thread and state in ('offered', 'draft');
  return found;
end $$;
revoke all on function public.beirur_draft_save(uuid, jsonb, text, text, int) from public, anon, authenticated;
grant execute on function public.beirur_draft_save(uuid, jsonb, text, text, int) to service_role;

create or replace function public.beirur_draft_release(p_thread uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update beirur_library set drafting_at = null where thread_id = p_thread;
end $$;
revoke all on function public.beirur_draft_release(uuid) from public, anon, authenticated;
grant execute on function public.beirur_draft_release(uuid) to service_role;

-- ---------- what the opener (or the management) does ----------
create or replace function public.beirur_guard(p_thread uuid) returns beirur_library
language plpgsql security definer set search_path = public as $$
declare b beirur_library;
begin
  if (select auth.uid()) is null or not public.is_member() then raise exception 'members only' using errcode = '42501'; end if;
  if public.is_read_only() then raise exception 'read only' using errcode = '42501'; end if;
  if not public.beirur_can(p_thread) then raise exception 'only the opener or the management' using errcode = '42501'; end if;
  if not public.beirur_place_ok(p_thread) then raise exception 'not an open place' using errcode = '42501'; end if;
  select * into b from beirur_library where thread_id = p_thread for update;
  if not found then raise exception 'no summary here' using errcode = '22023'; end if;
  return b;
end $$;
revoke all on function public.beirur_guard(uuid) from public, anon;
grant execute on function public.beirur_guard(uuid) to authenticated;

-- "לא עכשיו": the offer, or a draft, is put down; it is never offered again
create or replace function public.beirur_decline(p_thread uuid) returns void
language plpgsql security definer set search_path = public as $$
declare b beirur_library;
begin
  b := public.beirur_guard(p_thread);
  if b.state not in ('offered', 'draft') then raise exception 'nothing to put down' using errcode = '22023'; end if;
  update beirur_library set state = 'declined', data = null, domain = null, drafting_at = null, edited_by = (select auth.uid()), edited_at = now() where thread_id = p_thread;
end $$;
revoke all on function public.beirur_decline(uuid) from public, anon;
grant execute on function public.beirur_decline(uuid) to authenticated;

-- editing a draft (the title stays the discussion's own)
create or replace function public.beirur_edit(p_thread uuid, p_data jsonb, p_domain text default null) returns void
language plpgsql security definer set search_path = public as $$
declare b beirur_library; d jsonb;
begin
  b := public.beirur_guard(p_thread);
  if b.state <> 'draft' then raise exception 'only a draft is edited' using errcode = '22023'; end if;
  d := jsonb_set(coalesce(p_data, '{}'::jsonb), '{title}', coalesce(b.data -> 'title', to_jsonb(''::text)));
  if not public.beirur_data_ok(d) then raise exception 'the summary does not fit the form' using errcode = '22023'; end if;
  if p_domain is not null and p_domain not in ('halacha', 'machshava', 'avoda') then raise exception 'unknown domain' using errcode = '22023'; end if;
  update beirur_library set data = d, domain = coalesce(p_domain, domain), edited_by = (select auth.uid()), edited_at = now() where thread_id = p_thread;
end $$;
revoke all on function public.beirur_edit(uuid, jsonb, text) from public, anon;
grant execute on function public.beirur_edit(uuid, jsonb, text) to authenticated;

-- the shelf can be changed, in a draft and in an approved summary
create or replace function public.beirur_domain(p_thread uuid, p_domain text) returns void
language plpgsql security definer set search_path = public as $$
declare b beirur_library;
begin
  b := public.beirur_guard(p_thread);
  if b.state not in ('draft', 'approved') then raise exception 'no summary to move' using errcode = '22023'; end if;
  if p_domain not in ('halacha', 'machshava', 'avoda') then raise exception 'unknown domain' using errcode = '22023'; end if;
  update beirur_library set domain = p_domain, edited_by = (select auth.uid()), edited_at = now() where thread_id = p_thread;
end $$;
revoke all on function public.beirur_domain(uuid, text) from public, anon;
grant execute on function public.beirur_domain(uuid, text) to authenticated;

create or replace function public.beirur_approve(p_thread uuid) returns void
language plpgsql security definer set search_path = public as $$
declare b beirur_library;
begin
  b := public.beirur_guard(p_thread);
  if b.state <> 'draft' then raise exception 'only a draft is approved' using errcode = '22023'; end if;
  if b.data is null or btrim(coalesce(b.data ->> 'question', '')) = '' or btrim(coalesce(b.data ->> 'reached', '')) = '' or b.domain is null then
    raise exception 'the question, where it reached and the domain are needed' using errcode = '22023';
  end if;
  -- a message that was deleted or hidden after the draft was written may still be in it: the draft is written again, from what is left
  if (select count(*) from posts p where p.thread_id = p_thread and not p.deleted and not p.by_ai and p.hidden_at is null and p.author is not null) < b.posts_seen then
    raise exception 'a message was removed since the draft was written' using errcode = '22023';
  end if;
  update beirur_library set state = 'approved', approved_by = (select auth.uid()), approved_at = now() where thread_id = p_thread;
end $$;
revoke all on function public.beirur_approve(uuid) from public, anon;
grant execute on function public.beirur_approve(uuid) to authenticated;

-- taking a summary off the shelf: back to a draft, to be edited again
create or replace function public.beirur_withdraw(p_thread uuid) returns void
language plpgsql security definer set search_path = public as $$
declare b beirur_library;
begin
  b := public.beirur_guard(p_thread);
  if b.state <> 'approved' then raise exception 'not on the shelf' using errcode = '22023'; end if;
  update beirur_library set state = 'draft', approved_by = null, approved_at = null, edited_by = (select auth.uid()), edited_at = now() where thread_id = p_thread;
end $$;
revoke all on function public.beirur_withdraw(uuid) from public, anon;
grant execute on function public.beirur_withdraw(uuid) to authenticated;
