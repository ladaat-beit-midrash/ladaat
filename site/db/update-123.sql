-- לדעת · update 123: הצעת תגית לדיון של חבר אחר (15.11.2026, משה אישר את פניית יוסי, 67a676da)
-- חבר שמוסיף תגית לדיון שלא הוא פתח לא מוסיף אותה מיד. התגית נעשית הצעה (tag_proposals):
--  * כותב הדיון מקבל התראה (מסוג 'tagprop', עם קישור לדיון), ושם, בשורת התגיות, הוא רואה "אישור" ו"לא". גם ועדת רוח האתר יכולה להחליט (is_guard).
--  * אין תשובה תוך יומיים: התגית נוספת מעצמה (tag_proposals_auto, כל שעה ב-pg_cron).
--  * הכותב וההנהלה מוסיפים תגית ישירות, כמו קודם.
--  * גם דף ישן ששולח את הדיון עם תגית חדשה (בלי tag_propose) לא מוסיף אותה: guard_thread הופך אותה להצעה.
-- תגיות סגורות ותגיות לנשואים לא מוצעות כך, כמו שלא נוספו קודם. אפשר להריץ פעמיים. ביטול: update-123-revert.sql

create table if not exists public.tag_proposals (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.threads(id) on delete cascade,
  tag text not null,
  by_member uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'auto')),
  decided_by uuid,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists tag_proposals_one_pending on public.tag_proposals (thread_id, tag) where status = 'pending';
create index if not exists tag_proposals_pending_at on public.tag_proposals (created_at) where status = 'pending';
alter table public.tag_proposals enable row level security;
-- nothing is read or written directly: only through the functions below
revoke all on public.tag_proposals from anon, authenticated;

-- may this member decide on proposals for this discussion: its author, the management, the committee
create or replace function public.tag_can_decide(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (public.is_guard() or exists (select 1 from threads where id = t and author = auth.uid()));
$$;
revoke all on function public.tag_can_decide(uuid) from public, anon, authenticated;

-- one proposal (the inside of tag_propose and of guard_thread): checks, a row, a notice to the author. false when nothing was proposed
create or replace function public.tag_propose_do(t uuid, g text, who uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare th record; nm text; pid uuid;
begin
  select id, author, title, space_id, tags into th from threads where id = t and deleted_at is null;
  if th.id is null or th.author = who or g = any(coalesce(th.tags, '{}')) then return false; end if;
  if not exists (select 1 from categories c where c.name = g and not c.restricted and not c.married_only) then return false; end if;
  if not public.can_see_space(th.space_id) then return false; end if;
  insert into tag_proposals (thread_id, tag, by_member) values (t, g, who)
    on conflict (thread_id, tag) where status = 'pending' do nothing returning id into pid;
  if pid is null then return true; end if;   -- already proposed: nothing more to say
  select name into nm from profiles where id = who;
  perform public.note_send(th.author, 'tagprop',
    coalesce(nm, 'מישהו') || ' מציע להוסיף לדיון שלך "' || public.note_plain(th.title, 80) || '" את התגית "' || g || '". אפשר לאשר או לדחות בשורת התגיות. בלי תשובה תוך יומיים, התגית תתווסף מעצמה.',
    jsonb_build_object('s', th.space_id, 't', th.id));
  return true;
end $$;
revoke all on function public.tag_propose_do(uuid, text, uuid) from public, anon, authenticated;

create or replace function public.tag_propose(thread uuid, tag text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if (select count(*) from tag_proposals where by_member = auth.uid() and created_at > now() - interval '1 day') >= 30 then
    raise exception 'too many today' using errcode = '22023';
  end if;
  return public.tag_propose_do(thread, btrim(tag), auth.uid());
end $$;
revoke all on function public.tag_propose(uuid, text) from public, anon;
grant execute on function public.tag_propose(uuid, text) to authenticated;

-- the pending proposals of one discussion, for whoever may see them: who decides sees all; a member sees their own
create or replace function public.tag_proposals_for(thread uuid)
returns table (id uuid, tag text, by_member uuid, mine boolean, can_decide boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.tag, p.by_member, p.by_member = auth.uid(), public.tag_can_decide(p.thread_id)
  from tag_proposals p
  where p.thread_id = thread and p.status = 'pending' and auth.uid() is not null
    and (p.by_member = auth.uid() or public.tag_can_decide(p.thread_id))
  order by p.created_at;
$$;
revoke all on function public.tag_proposals_for(uuid) from public, anon;
grant execute on function public.tag_proposals_for(uuid) to authenticated;

-- the decision. On approval the tag goes onto the discussion past guard_thread (ladaat.tag_ok), so the committee can approve too
create or replace function public.tag_decide(proposal uuid, ok boolean) returns boolean
language plpgsql security definer set search_path = public as $$
declare p record;
begin
  select * into p from tag_proposals where id = proposal and status = 'pending' for update;
  if p.id is null then return false; end if;
  if not public.tag_can_decide(p.thread_id) then raise exception 'not yours to decide'; end if;
  update tag_proposals set status = case when ok then 'approved' else 'rejected' end, decided_by = auth.uid(), decided_at = now() where id = p.id;
  if ok then
    perform set_config('ladaat.tag_ok', 'yes', true);
    update threads set tags = coalesce(tags, '{}') || p.tag where id = p.thread_id and not (p.tag = any(coalesce(tags, '{}')));
    perform set_config('ladaat.tag_ok', 'no', true);
  end if;
  return true;
end $$;
revoke all on function public.tag_decide(uuid, boolean) from public, anon;
grant execute on function public.tag_decide(uuid, boolean) to authenticated;

-- two days without an answer: approved by itself (pg_cron, every hour). Only for the server
create or replace function public.tag_proposals_auto() returns int
language plpgsql security definer set search_path = public as $$
declare p record; n int := 0;
begin
  perform set_config('ladaat.tag_ok', 'yes', true);
  for p in select * from tag_proposals where status = 'pending' and created_at < now() - interval '2 days' for update skip locked loop
    update tag_proposals set status = 'auto', decided_at = now() where id = p.id;
    update threads set tags = coalesce(tags, '{}') || p.tag where id = p.thread_id and deleted_at is null and not (p.tag = any(coalesce(tags, '{}')));
    n := n + 1;
  end loop;
  perform set_config('ladaat.tag_ok', 'no', true);
  return n;
end $$;
revoke all on function public.tag_proposals_auto() from public, anon, authenticated;
select cron.unschedule('ladaat-tag-auto') where exists (select 1 from cron.job where jobname = 'ladaat-tag-auto');
select cron.schedule('ladaat-tag-auto', '25 * * * *', $$select public.tag_proposals_auto()$$);

-- guard_thread: a tag a member adds to someone else's discussion becomes a proposal; tag_decide and tag_proposals_auto pass (ladaat.tag_ok)
create or replace function public.guard_thread() returns trigger
language plpgsql security definer set search_path = public as $$
declare g text;
begin
  if auth.uid() is null or public.is_admin() then return new; end if;
  if new.author is distinct from old.author then
    raise exception 'רק כותב השרשור או ההנהלה יכולים לשנות את זה';
  end if;
  if current_setting('ladaat.counting_view', true) is distinct from 'yes' then new.views := old.views; end if;
  new.space_id := old.space_id;
  new.pinned := old.pinned;
  if old.author is distinct from auth.uid() then
    new.title := old.title;
    new.abstract := old.abstract;
    new.kind := old.kind;
    new.flavor := old.flavor;
    new.flavors := old.flavors;
    new.created_at := old.created_at;
    if current_setting('ladaat.tag_ok', true) = 'yes' then
      new.tags := coalesce(old.tags, '{}') || coalesce((
        select array_agg(x) from unnest(new.tags) x
        where x <> all (coalesce(old.tags, '{}'))
          and not exists (select 1 from categories c where c.name = x and (c.restricted or c.married_only))), '{}');
    else
      for g in select x from unnest(coalesce(new.tags, '{}')) x where x <> all (coalesce(old.tags, '{}')) loop
        perform public.tag_propose_do(old.id, g, auth.uid());
      end loop;
      new.tags := old.tags;
    end if;
  else
    new.tags := coalesce(new.tags, '{}') || coalesce((
      select array_agg(g2) from unnest(old.tags) g2
      where g2 <> all (coalesce(new.tags, '{}'))
        and exists (select 1 from categories c where c.name = g2 and (c.restricted or c.married_only))), '{}');
  end if;
  return new;
end $$;

revoke execute on function public.guard_thread() from public, anon;
select 'עדכון 123 הותקן' as status;
