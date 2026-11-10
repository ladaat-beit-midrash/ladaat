-- ============================================================================
-- לדעת · update 66: members who stopped writing. Undo with update-66-revert.sql.
--   * After N days with no message (default 30): one warm personal mail, through the site's mail (notice_call, update-52).
--   * After M days (default 60): a notice to the management and a line in ניהול, to keep the member or remove them, in one click.
--   * Nobody is removed by itself. "Remove" only marks the member (profiles.removed_at): every message stays, and the member no longer
--     counts as one (is_member), so the site's rules close it to them. "Keep" or bringing back clears the mark.
--   * The test account "לדעת את השם" is never written to or counted.
--   * The days are a setting the management changes in ניהול (settings key "inactive": {"warn": 30, "alert": 60}).
--   * Runs every day at 10:00 (Israel, by UTC 08:00), Sunday to Thursday, so a mail is never asked for on Shabbat (pg_cron, where it exists).
-- ============================================================================

alter table public.profiles add column if not exists removed_at timestamptz;
alter table public.profiles add column if not exists removed_by uuid;

-- a removed member is no longer a member: every rule that asks is_member() closes to them. Their own rows stay theirs.
create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and removed_at is null);
$$;

-- what was sent to whom, so each step happens once per silence (a new message starts the count again)
create table if not exists public.inactive_notes (
  id bigserial primary key,
  member_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('warn', 'alert')),
  days int not null,
  at timestamptz not null default now(),
  decided text check (decided in ('keep', 'removed')),
  decided_by uuid,
  decided_at timestamptz
);
create index if not exists inactive_notes_member on public.inactive_notes (member_id, at);
alter table public.inactive_notes enable row level security;
drop policy if exists "management reads the silences" on public.inactive_notes;
create policy "management reads the silences" on public.inactive_notes for select to authenticated using (public.is_admin());

insert into public.settings (key, value) values ('inactive', '{"warn": 30, "alert": 60}') on conflict (key) do nothing;

-- the daily check. Returns how many mails and how many notices it asked for.
create or replace function public.inactive_check() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  cfg jsonb := coalesce((select value from settings where key = 'inactive'), '{}');
  warn int := greatest(coalesce((cfg->>'warn')::int, 30), 7);
  alert int := greatest(coalesce((cfg->>'alert')::int, 60), warn + 1);
  link text := coalesce(cfg->>'link', 'https://divine-sunset-7d29.ml364412435.workers.dev/');
  m record; mails int := 0; notices int := 0;
begin
  for m in
    select p.id, p.name, coalesce((select max(x.created_at) from posts x where x.author = p.id), p.joined_at, now()) as last_at
    from profiles p
    -- the system's test account (l364412435@gmail.com, shown as לדעת את הוי"ה) by its id, and by the name it had
    where p.removed_at is null and p.id <> '50d832e4-4cbe-47dd-9482-544e40d8c7e4' and p.name is distinct from 'לדעת את השם'
  loop
    -- 1. the warm word, once per silence
    if m.last_at < now() - make_interval(days => warn)
       and not exists (select 1 from inactive_notes n where n.member_id = m.id and n.kind = 'warn' and n.at > m.last_at) then
      perform public.notice_call(jsonb_build_object(
        'subject', 'מתגעגעים אליך בבית המדרש',
        'text', 'שלום ' || split_part(coalesce(m.name, ''), ' ', 1) || ',' || E'\n\n' ||
          'מה שלומך? מתגעגעים אליך בבית המדרש. כבר זמן מה לא שמענו ממך, ודבריך חסרים לנו.' || E'\n\n' ||
          'נשמח לראותך שוב: ' || link || E'\n\n' || 'בברכה,' || E'\n' || 'בית המדרש לדעת',
        'members', jsonb_build_array(m.id), 'send', true));   -- without send:true the mail function only rehearses
      insert into inactive_notes (member_id, kind, days) values (m.id, 'warn', extract(day from now() - m.last_at)::int);
      mails := mails + 1;
    end if;
    -- 2. the management decides, once per silence
    if m.last_at < now() - make_interval(days => alert)
       and not exists (select 1 from inactive_notes n where n.member_id = m.id and n.kind = 'alert' and n.at > m.last_at) then
      insert into inactive_notes (member_id, kind, days) values (m.id, 'alert', extract(day from now() - m.last_at)::int);
      insert into notifications (to_member, kind, text, target)
        select a.id, 'admin', coalesce(m.name, 'חבר') || ' לא כתב ' || extract(day from now() - m.last_at)::int || ' ימים. אפשר להשאיר או להסיר, בניהול.', jsonb_build_object('admin', 'inactive')
        from profiles a where a.is_admin and a.removed_at is null;
      insert into admin_log (by_member, text) values (null, 'חבר לא כותב ' || alert || ' ימים: ' || coalesce(m.name, '') || ' (ממתין להחלטה בניהול)');
      notices := notices + 1;
    end if;
  end loop;
  return jsonb_build_object('mails', mails, 'notices', notices);
end $$;
revoke all on function public.inactive_check() from public, anon, authenticated;

-- the management's one click: keep (and bring back a removed member), or remove
create or replace function public.member_decision(m uuid, keep boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'only the management decides' using errcode = '42501'; end if;
  if m = auth.uid() then raise exception 'not oneself' using errcode = '22023'; end if;
  update profiles set removed_at = case when keep then null else now() end, removed_by = case when keep then null else auth.uid() end where id = m;
  update inactive_notes set decided = case when keep then 'keep' else 'removed' end, decided_by = auth.uid(), decided_at = now()
    where member_id = m and kind = 'alert' and decided is distinct from (case when keep then 'keep' else 'removed' end);   -- bringing back a removed member changes its decision too
  insert into admin_log (by_member, text) select auth.uid(), (case when keep then 'השאיר את ' else 'הסיר את ' end) || coalesce(name, '') from profiles where id = m;
end $$;
revoke all on function public.member_decision(uuid, boolean) from public, anon;
grant execute on function public.member_decision(uuid, boolean) to authenticated;

-- every day at 10:00 in Israel, Sunday to Thursday
do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'ladaat-inactive';
    perform cron.schedule('ladaat-inactive', '0 8 * * 0-4', 'select public.inactive_check()');
  end if;
end $$;

select 'update 66 installed' as status;
