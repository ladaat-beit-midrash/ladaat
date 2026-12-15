-- update-268 (בית המדרש יד, 15.12.2026): הצעה להעביר שאלה מהצ'אט הפרטי לבית המדרש, והמערכת שלומדת מההחלטות.
-- משה אישר (15.12): ההצעה פעילה לכולם, עם ״לא להציע לי״. העברה בפועל רק אם שני הצדדים מסכימים. מודל קטן רשאי לבדוק רק את נוסח השאלה של השואל.
-- מה נשמר: מספרים וקודים בלבד. אין כאן טקסט של שאלה, אין שם, ואין ציטוט. השורות נמחקות עם השיחה (on delete cascade).
-- טבלאות: share_offers (שורה לכל הצעה), share_tuning (המשקלים והסף, שורה לכל גרסה), share_offer_agg (צבירה אחרי 180 יום),
--   share_fit_cache ו-share_fit_use (המודל הקטן: תוצאה לפי hash, ומכסה יומית), רק לפונקציית השרת sharefit.
-- פונקציות: share_offer_make, share_offer_decide, share_offer_published, share_offer_mine, share_tuning_run, share_tuning_admin, share_stats.
-- הכתיבה רק דרך הפונקציות (אין כללי כתיבה בטבלה). הקריאה: השואל רואה את שלו; הצד השני רואה הצעה רק אחרי שהשואל הסכים; המנהל רואה את כולן (בלי טקסט).
-- privacy: אין כאן תוכן של שיחה. חבר קורא רק דרך share_offer_mine (השואל את שלו; הצד השני רק אחרי שהשואל הסכים), ולא את הטבלה; הפונקציות בודקות חברות בשיחה.
-- privacy-test: privacy-leaks.js, shareOffers (חבר מחוץ לשיחה לא רואה, לא מחליט ולא פותח הצעה; הצד השני לא רואה לפני ההסכמה של השואל).
-- בטוח להריץ שוב. ביטול: update-268-revert.sql.
begin;

create table if not exists public.share_tuning (
  version     int primary key,
  weights     jsonb not null default '{"q":2,"long":1,"src":2,"quote":1,"round":1}',
  threshold   numeric not null default 5 check (threshold between 4 and 7),
  stage       text not null default 'all' check (stage in ('shadow','admins','all')),
  frozen      boolean not null default false,
  halted      boolean not null default false,
  active      boolean not null default false,
  note        text,
  updated_at  timestamptz not null default now()
);
insert into public.share_tuning (version, active, note) values (1, true, 'ברירת מחדל: משקלים וסף מהתוכנית של בית המדרש ט') on conflict do nothing;
create unique index if not exists share_tuning_one_active on public.share_tuning ((true)) where active;

create table if not exists public.share_offers (
  id               uuid primary key default gen_random_uuid(),
  space_id         uuid not null references public.spaces(id) on delete cascade,
  msg_id           uuid references public.posts(id) on delete set null,   -- ההודעה של השואל (מצביע בלבד, לא טקסט)
  asker            uuid not null references public.profiles(id) on delete cascade,
  other            uuid not null references public.profiles(id) on delete cascade,
  created_at       timestamptz not null default now(),
  expires_at       timestamptz not null default now() + interval '24 hours',
  shadow           boolean not null default false,        -- נרשמה ולא הוצגה
  n_words          int not null check (n_words between 0 and 200),     -- בקופסאות של 4
  n_msgs           int not null check (n_msgs between 0 and 100),
  n_participants   int not null default 2,
  n_sources        int not null check (n_sources between 0 and 4),
  q_type           text not null check (q_type in ('halacha','peirush','havana','machshava','other')),
  minutes_span     int not null check (minutes_span between 0 and 100000),  -- בקופסאות של 10
  f_q              boolean not null default false,
  f_long           boolean not null default false,
  f_quote          boolean not null default false,
  f_round          boolean not null default false,
  rule_score       int not null check (rule_score between 0 and 12),
  model_fit        numeric check (model_fit between 0 and 1),
  tuning_version   int,
  asker_choice     text check (asker_choice in ('agree','decline','never')),
  asker_decided_at timestamptz,
  other_choice     text check (other_choice in ('agree','decline','never')),
  other_decided_at timestamptz,
  time_to_decide_s int,
  published        boolean not null default false,
  published_at     timestamptz,
  thread_id        text,
  replies_7d       int,
  helpful_marks_7d int,
  outcome_done     boolean not null default false
);
create index if not exists share_offers_asker on public.share_offers (asker, created_at desc);
create index if not exists share_offers_space on public.share_offers (space_id, created_at desc);
alter table public.share_offers enable row level security;
alter table public.share_tuning enable row level security;
drop policy if exists "asker reads own offers" on public.share_offers;
drop policy if exists "other reads after asker agreed" on public.share_offers;
-- חבר לא קורא את הטבלה ישירות (כך שדחייה של צד אחד לא נחשפת לשני): רק דרך share_offer_mine
drop policy if exists "management reads offers" on public.share_offers;
drop policy if exists "members read the active tuning" on public.share_tuning;
drop policy if exists "management reads tuning" on public.share_tuning;
create policy "management reads offers" on public.share_offers for select using ((select is_admin()));
create policy "members read the active tuning" on public.share_tuning for select using ((select is_member()) and active);
create policy "management reads tuning" on public.share_tuning for select using ((select is_admin()));

create table if not exists public.share_offer_agg (
  week        date not null,
  q_type      text not null,
  n           int not null default 0,
  agreed      int not null default 0,
  declined    int not null default 0,
  ignored     int not null default 0,
  primary key (week, q_type)
);
alter table public.share_offer_agg enable row level security;
drop policy if exists "management reads the agg" on public.share_offer_agg;
create policy "management reads the agg" on public.share_offer_agg for select using ((select is_admin()));

-- המודל הקטן (sharefit): תוצאה לפי hash של הנוסח (ה-hash לבד נשמר, לא הנוסח), ומכסה: 5 ביום לחבר ותקרה כללית. בלי כללי גישה: רק מפתח השירות
create table if not exists public.share_fit_cache (h text primary key, fit numeric not null, reason text not null, at timestamptz not null default now());
create table if not exists public.share_fit_use (member_id uuid not null references public.profiles(id) on delete cascade, day date not null default current_date, n int not null default 0, primary key (member_id, day));
alter table public.share_fit_cache enable row level security;
alter table public.share_fit_use enable row level security;

-- הצעה חדשה. השרת אוכף את המכסות (לא רק הדפדפן). מחזיר {id, shadow} או {no: סיבה}
create or replace function public.share_offer_make(p_space uuid, p_msg uuid, p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); sp public.spaces; oth uuid; t public.share_tuning; n int; last_at timestamptz; hist text[]; newest timestamptz;
        nw int; nm int; ns int; qt text; ms int; sc int; fit numeric; oid uuid;
begin
  if me is null or not public.is_member() then return jsonb_build_object('no','member'); end if;
  select * into sp from public.spaces where id = p_space;
  if sp.id is null or sp.kind <> 'chat' or sp.is_public or sp.fixed then return jsonb_build_object('no','space'); end if;
  if not exists (select 1 from public.space_members where space_id = p_space and member_id = me) then return jsonb_build_object('no','space'); end if;
  select count(*) into n from public.space_members where space_id = p_space;
  if n <> 2 then return jsonb_build_object('no','space'); end if;
  select member_id into oth from public.space_members where space_id = p_space and member_id <> me;
  if oth is null then return jsonb_build_object('no','space'); end if;
  -- ההודעה היא של השואל, בשיחה הזאת
  if not exists (select 1 from public.posts where id = p_msg and space_id = p_space and author = me and not deleted) then return jsonb_build_object('no','msg'); end if;
  select * into t from public.share_tuning where active;
  if t.version is null or t.halted then return jsonb_build_object('no','halted'); end if;
  if t.stage = 'admins' and not public.is_admin() then return jsonb_build_object('no','stage'); end if;
  -- מכסות (רק הצעות שהוצגו)
  if exists (select 1 from public.share_offers where space_id = p_space and msg_id = p_msg) then return jsonb_build_object('no','same'); end if;
  if exists (select 1 from public.share_offers where space_id = p_space and not shadow and created_at > now() - interval '7 days') then return jsonb_build_object('no','space_week'); end if;
  if exists (select 1 from public.share_offers where space_id = p_space and not shadow and created_at > now() - interval '30 days'
             and (asker_choice in ('decline','never') or other_choice in ('decline','never'))) then return jsonb_build_object('no','space_cool'); end if;
  if exists (select 1 from public.share_offers where asker = me and not shadow and created_at > now() - interval '1 day') then return jsonb_build_object('no','day'); end if;
  select count(*) into n from public.share_offers where asker = me and not shadow and created_at > now() - interval '7 days';
  if n >= 2 then return jsonb_build_object('no','week'); end if;
  -- שלוש התעלמויות רצופות, או שתי דחיות רצופות: 30 יום מההצעה האחרונה
  select array_agg(c order by ca desc), max(ca) into hist, newest from (select coalesce(asker_choice, 'ignore') c, created_at ca from public.share_offers
    where asker = me and not shadow and created_at > now() - interval '120 days' and (asker_choice is not null or expires_at < now()) order by created_at desc limit 3) z;
  if newest is not null and newest > now() - interval '30 days'
     and ((cardinality(hist) = 3 and hist = array['ignore','ignore','ignore']) or (cardinality(hist) >= 2 and hist[1] = 'decline' and hist[2] = 'decline')) then return jsonb_build_object('no','member_cool'); end if;
  -- מאפיינים: רק מספרים בטווחים
  nw := least(200, greatest(0, coalesce((p->>'n_words')::int, 0))); nm := least(100, greatest(0, coalesce((p->>'n_msgs')::int, 0)));
  ns := least(4, greatest(0, coalesce((p->>'n_sources')::int, 0))); ms := least(100000, greatest(0, coalesce((p->>'minutes_span')::int, 0)));
  qt := coalesce(p->>'q_type', 'other'); if qt not in ('halacha','peirush','havana','machshava','other') then qt := 'other'; end if;
  sc := least(12, greatest(0, coalesce((p->>'rule_score')::int, 0)));
  fit := case when p ? 'model_fit' and jsonb_typeof(p->'model_fit') = 'number' then least(1, greatest(0, (p->>'model_fit')::numeric)) end;
  insert into public.share_offers (space_id, msg_id, asker, other, shadow, n_words, n_msgs, n_sources, q_type, minutes_span, f_q, f_long, f_quote, f_round, rule_score, model_fit, tuning_version)
  values (p_space, p_msg, me, oth, t.stage = 'shadow', nw, nm, ns, qt, ms, coalesce((p->>'f_q')::boolean, false), coalesce((p->>'f_long')::boolean, false),
          coalesce((p->>'f_quote')::boolean, false), coalesce((p->>'f_round')::boolean, false), sc, fit, t.version) returning id into oid;
  return jsonb_build_object('id', oid, 'shadow', t.stage = 'shadow');
end $$;

-- החלטה. השואל: agree / decline / never (בתוך 24 שעות מההצעה). הצד השני: agree / decline / never, רק אחרי שהשואל הסכים, ובתוך 48 שעות
create or replace function public.share_offer_decide(p_id uuid, p_choice text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); o public.share_offers;
begin
  if me is null or p_choice not in ('agree','decline','never') then return jsonb_build_object('no','bad'); end if;
  select * into o from public.share_offers where id = p_id for update;
  if o.id is null or o.shadow then return jsonb_build_object('no','gone'); end if;
  if o.asker = me then
    if o.asker_choice is not null then return jsonb_build_object('no','done'); end if;
    if now() > o.expires_at then return jsonb_build_object('no','expired'); end if;
    update public.share_offers set asker_choice = p_choice, asker_decided_at = now(), time_to_decide_s = extract(epoch from now() - created_at)::int where id = p_id;
  elsif o.other = me then
    if o.asker_choice is distinct from 'agree' then return jsonb_build_object('no','gone'); end if;
    if o.other_choice is not null then return jsonb_build_object('no','done'); end if;
    if now() > o.asker_decided_at + interval '48 hours' then return jsonb_build_object('no','expired'); end if;
    update public.share_offers set other_choice = p_choice, other_decided_at = now() where id = p_id;
  else return jsonb_build_object('no','gone'); end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.share_offer_published(p_id uuid, p_thread text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  update public.share_offers set published = true, published_at = now(), thread_id = left(p_thread, 80)
   where id = p_id and asker = auth.uid() and asker_choice = 'agree' and other_choice = 'agree' and not published;
  return jsonb_build_object('ok', found);
end $$;

-- מה שפתוח עכשיו אצל החבר: [{id, space_id, role, state}]. state: ask (השואל מחליט), wait (השואל הסכים, מחכה לצד השני), theirs (הצד השני מחליט), edit (שניהם הסכימו, השואל עורך), done (פורסם)
drop function if exists public.share_offer_mine();
create or replace function public.share_offer_mine()
returns table (id uuid, space_id uuid, role text, state text, created_at timestamptz, thread_id text, msg_id uuid)
language sql stable security definer set search_path = public as $$
  select z.* from (
    select o.id, o.space_id, case when o.asker = auth.uid() then 'asker' else 'other' end as role,
      case when o.asker = auth.uid() then
             case when o.published then 'done' when o.asker_choice is null and now() <= o.expires_at then 'ask'
                  when o.asker_choice = 'agree' and o.other_choice is null and now() <= o.asker_decided_at + interval '48 hours' then 'wait'
                  when o.asker_choice = 'agree' and o.other_choice = 'agree' and now() <= o.other_decided_at + interval '48 hours' then 'edit' end
           else case when o.asker_choice = 'agree' and o.other_choice is null and now() <= o.asker_decided_at + interval '48 hours' then 'theirs' end end as state,
      o.created_at, o.thread_id, o.msg_id
    from public.share_offers o
    where not o.shadow and (o.asker = auth.uid() or o.other = auth.uid()) and o.created_at > now() - interval '10 days'
  ) z where z.state is not null
$$;

-- ממלא את התוצאה אחרי פרסום (תגובות של אחרים ב-7 הימים הראשונים), מקבץ הצעות ישנות מ-180 יום, ומעדכן משקלים וסף.
-- אין כאן רגרסיה לוגיסטית: לכל מאפיין משווים את שיעור ההסכמה כשהוא קיים וכשלא, ומזיזים את המשקל לאט, בין חצי לפעם וחצי מהמשקל ההתחלתי.
-- בלי 100 הצעות שהוצגו ובלי 30 החלטות למאפיין: לא זזים. הסף זז לכיוון שיעור הסכמה של כ-60%, עד חצי נקודה בשבוע, בין 4 ל-7.
-- עצירת חירום: מ-50 ההצעות האחרונות יותר מ-70% נדחו: halted, עד בדיקה של משה. ״הקפא״ עוצר כל עדכון.
create or replace function public.share_tuning_run()
returns jsonb language plpgsql security definer set search_path = public as $$
declare t public.share_tuning; base jsonb := '{"q":2,"long":1,"src":2,"quote":1,"round":1}'; w jsonb; k text; fcol text; a_n int; b_n int; a_r numeric; b_r numeric; lo numeric;
        total int; agree_rate numeric; thr numeric; bad int; last50 int; nver int; cnt int;
begin
  if auth.uid() is not null and not public.is_admin() then raise exception 'management only'; end if;
  update public.share_offers o set
    replies_7d = (select count(*) from public.posts p where p.thread_id::text = o.thread_id and p.author is distinct from o.asker and not p.deleted and p.created_at < o.published_at + interval '7 days'),
    helpful_marks_7d = (select count(*) from public.reactions r join public.posts p on p.id = r.post_id where p.thread_id::text = o.thread_id and r.member_id is distinct from o.asker and r.created_at < o.published_at + interval '7 days'),
    outcome_done = true
   where published and not outcome_done and published_at < now() - interval '7 days';
  insert into public.share_offer_agg (week, q_type, n, agreed, declined, ignored)
    select date_trunc('week', created_at)::date, q_type, count(*), count(*) filter (where asker_choice = 'agree' and other_choice = 'agree'),
           count(*) filter (where asker_choice in ('decline','never') or other_choice in ('decline','never')), count(*) filter (where asker_choice is null)
    from public.share_offers where created_at < now() - interval '180 days' and not shadow group by 1, 2
    on conflict (week, q_type) do update set n = share_offer_agg.n + excluded.n, agreed = share_offer_agg.agreed + excluded.agreed, declined = share_offer_agg.declined + excluded.declined, ignored = share_offer_agg.ignored + excluded.ignored;
  delete from public.share_offers where created_at < now() - interval '180 days';
  select * into t from public.share_tuning where active;
  if t.version is null then return jsonb_build_object('no','none'); end if;
  -- עצירת חירום
  select count(*), count(*) filter (where asker_choice in ('decline','never') or other_choice in ('decline','never')) into last50, bad
    from (select * from public.share_offers where not shadow and (asker_choice is not null) order by created_at desc limit 50) z;
  if last50 >= 50 and bad * 10 > last50 * 7 and not t.halted then update public.share_tuning set halted = true, updated_at = now() where version = t.version; return jsonb_build_object('halted', true, 'bad', bad, 'of', last50); end if;
  if t.frozen then return jsonb_build_object('frozen', true); end if;
  select count(*) into total from public.share_offers where not shadow and asker_choice is not null;
  if total < 100 then return jsonb_build_object('waiting', total); end if;
  -- אות לכל הצעה: שניהם הסכימו = 1 (ואחרי פרסום: בלי תגובות של אחרים ב-7 ימים = 0.4); דחייה או ״לא להציע״ = 0; התעלמות = 0 במשקל 0.3
  drop table if exists _sig;
  create temp table _sig (f_q boolean, f_long boolean, f_quote boolean, f_round boolean, n_sources int, y numeric, wt numeric) on commit drop;
  insert into _sig select f_q, f_long, f_quote, f_round, n_sources,
      case when asker_choice = 'agree' and other_choice = 'agree' then case when published and outcome_done and coalesce(replies_7d, 0) = 0 then 0.4 else 1 end else 0 end,
      case when asker_choice is null then 0.3 else 1 end
    from (select * from public.share_offers where not shadow and (asker_choice is not null or expires_at < now()) order by created_at desc limit 300) z;
  w := t.weights; cnt := 0;
  foreach k in array array['q','long','src','quote','round'] loop
    fcol := case k when 'q' then 'f_q' when 'long' then 'f_long' when 'quote' then 'f_quote' when 'round' then 'f_round' else 'n_sources > 0' end;
    execute format('select count(*) filter (where %1$s), count(*) filter (where not (%1$s)),
        coalesce(sum(y*wt) filter (where %1$s) / nullif(sum(wt) filter (where %1$s), 0), 0.5), coalesce(sum(y*wt) filter (where not (%1$s)) / nullif(sum(wt) filter (where not (%1$s)), 0), 0.5) from _sig', fcol)
      into a_n, b_n, a_r, b_r;
    if a_n >= 30 and b_n >= 30 then
      lo := (base->>k)::numeric;   -- המשקל ההתחלתי; הגבולות: חצי עד פעם וחצי ממנו
      w := jsonb_set(w, array[k], to_jsonb(round(least(lo * 1.5, greatest(lo * 0.5, coalesce((w->>k)::numeric, lo) + (a_r - b_r) * 0.5)), 2)));
      cnt := cnt + 1;
    end if;
  end loop;
  select coalesce(sum(y*wt) / nullif(sum(wt), 0), 0) into agree_rate from _sig;
  thr := t.threshold + case when agree_rate > 0.66 then -0.5 when agree_rate < 0.54 then 0.5 else 0 end;
  thr := least(7, greatest(4, thr));
  -- גרסה חדשה (אפשר להחזיר קודמת)
  select max(version) + 1 into nver from public.share_tuning;
  update public.share_tuning set active = false where version = t.version;
  insert into public.share_tuning (version, weights, threshold, stage, frozen, halted, active, note) values (nver, w, thr, t.stage, false, false, true, 'עדכון שבועי, שיעור הסכמה ' || round(agree_rate * 100) || '%, ' || cnt || ' מאפיינים עודכנו');
  return jsonb_build_object('version', nver, 'threshold', thr, 'weights', w, 'agree_rate', agree_rate);
end $$;

-- דף הניהול: הקפאה, חזרה לגרסה קודמת, שחרור עצירה, שלב (shadow / admins / all)
create or replace function public.share_tuning_admin(p_frozen boolean default null, p_halted boolean default null, p_stage text default null, p_rollback int default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare t public.share_tuning;
begin
  if not public.is_admin() then raise exception 'management only'; end if;
  if p_rollback is not null then
    if not exists (select 1 from public.share_tuning where version = p_rollback) then return jsonb_build_object('no','version'); end if;
    update public.share_tuning set active = false where active; update public.share_tuning set active = true, updated_at = now() where version = p_rollback;
  end if;
  update public.share_tuning set frozen = coalesce(p_frozen, frozen), halted = coalesce(p_halted, halted), stage = coalesce(p_stage, stage), updated_at = now() where active;
  select * into t from public.share_tuning where active;
  return to_jsonb(t);
end $$;

-- דף הניהול: מספרים בלבד
create or replace function public.share_stats()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not public.is_admin() then raise exception 'management only'; end if;
  select jsonb_build_object(
    'tuning', (select to_jsonb(t) from public.share_tuning t where active),
    'versions', (select coalesce(jsonb_agg(jsonb_build_object('version', version, 'threshold', threshold, 'note', note) order by version desc), '[]') from (select * from public.share_tuning order by version desc limit 8) v),
    'shown', (select count(*) from public.share_offers where not shadow),
    'shadow', (select count(*) from public.share_offers where shadow),
    'both_agreed', (select count(*) from public.share_offers where asker_choice = 'agree' and other_choice = 'agree'),
    'declined', (select count(*) from public.share_offers where asker_choice in ('decline','never') or other_choice in ('decline','never')),
    'published', (select count(*) from public.share_offers where published),
    'by_feature', (select jsonb_agg(jsonb_build_object('f', f, 'n', n, 'agreed', a)) from (
        select 'q' f, count(*) filter (where f_q) n, count(*) filter (where f_q and asker_choice = 'agree' and other_choice = 'agree') a from public.share_offers where not shadow
        union all select 'long', count(*) filter (where f_long), count(*) filter (where f_long and asker_choice = 'agree' and other_choice = 'agree') from public.share_offers where not shadow
        union all select 'src', count(*) filter (where n_sources > 0), count(*) filter (where n_sources > 0 and asker_choice = 'agree' and other_choice = 'agree') from public.share_offers where not shadow
        union all select 'quote', count(*) filter (where f_quote), count(*) filter (where f_quote and asker_choice = 'agree' and other_choice = 'agree') from public.share_offers where not shadow
        union all select 'round', count(*) filter (where f_round), count(*) filter (where f_round and asker_choice = 'agree' and other_choice = 'agree') from public.share_offers where not shadow) z)
  ) into r;
  return r;
end $$;

revoke all on function public.share_offer_make(uuid, uuid, jsonb) from public, anon;
revoke all on function public.share_offer_decide(uuid, text) from public, anon;
revoke all on function public.share_offer_published(uuid, text) from public, anon;
revoke all on function public.share_offer_mine() from public, anon;
revoke all on function public.share_tuning_run() from public, anon;
revoke all on function public.share_tuning_admin(boolean, boolean, text, int) from public, anon;
revoke all on function public.share_stats() from public, anon;
grant execute on function public.share_offer_make(uuid, uuid, jsonb), public.share_offer_decide(uuid, text), public.share_offer_published(uuid, text), public.share_offer_mine(),
  public.share_tuning_admin(boolean, boolean, text, int), public.share_stats(), public.share_tuning_run() to authenticated;

-- פעם בשבוע, ביום ראשון בלילה (cron קיים באתר מאז update-10)
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobname) from cron.job where jobname = 'ladaat-share-tuning';
    perform cron.schedule('ladaat-share-tuning', '17 1 * * 0', $c$select public.share_tuning_run()$c$);
  end if;
end $$;
commit;
