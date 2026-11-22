-- update-228 (Moshe approved 22.11.2026): a line of blessing for a new member, from veteran members.
-- When a new member's account is made, three veteran and active members get a quiet notice in the bell: "X הצטרף לבית המדרש. רוצה לכתוב
-- לו שורת ברכה קצרה?". Veteran: a member for 90 days at least, who wrote in the last 30 days; each one is asked at most once in 30 days;
-- never the test account "לדעת את השם", never a removed member. The new member sees the lines in a window of their own, once, at the
-- first visit from the fourth day on (the site decides when; "ברוך הבא" of update-131 stays as it is).
--   welcome_lines            one row for each veteran asked; text is empty until written
--   welcome_line_write()     the veteran writes (or changes) the line, once the notice came
--   welcome_lines_for_me()   the new member reads the lines written to them, with the writers

create table if not exists public.welcome_lines (
  newcomer    uuid not null references public.profiles(id) on delete cascade,
  author      uuid not null references public.profiles(id) on delete cascade,
  invited_at  timestamptz not null default now(),
  text        text,
  written_at  timestamptz,
  primary key (newcomer, author)
);
create index if not exists welcome_lines_author on public.welcome_lines (author, invited_at desc);
alter table public.welcome_lines enable row level security;
revoke all on public.welcome_lines from anon, authenticated;
grant select on public.welcome_lines to authenticated;
-- the veteran sees the invitations sent to them; the new member reads through welcome_lines_for_me only (never who was asked and did not write)
drop policy if exists "a veteran reads his invitations" on public.welcome_lines;
create policy "a veteran reads his invitations" on public.welcome_lines for select using (author = (select auth.uid()));

create or replace function public.welcome_invite(p_newcomer uuid) returns int
language plpgsql security definer set search_path = public as $$
declare v record; n int := 0; who text;
begin
  select name into who from profiles where id = p_newcomer;
  if who is null then return 0; end if;
  for v in
    select pr.id from profiles pr
    where pr.id <> p_newcomer and pr.id <> '50d832e4-4cbe-47dd-9482-544e40d8c7e4'::uuid and pr.removed_at is null
      and pr.joined_at <= now() - interval '90 days'
      and exists (select 1 from posts p where p.author = pr.id and not p.deleted and not p.by_ai and p.created_at >= now() - interval '30 days')
      and not exists (select 1 from welcome_lines w where w.author = pr.id and w.invited_at >= now() - interval '30 days')
    order by random() limit 3
  loop
    insert into welcome_lines (newcomer, author) values (p_newcomer, v.id) on conflict do nothing;
    insert into notifications (to_member, kind, text, target)
      values (v.id, 'welcomeline', who || ' הצטרף לבית המדרש. רוצה לכתוב לו שורת ברכה קצרה?', jsonb_build_object('wl', p_newcomer));
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.welcome_invite(uuid) from public, anon, authenticated;

-- the trigger of update-131 makes the welcome; this one asks the three veterans. A failure never stops an account from being made
create or replace function public.welcome_invite_new_member() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.welcome_invite(new.id);
  return new;
exception when others then
  return new;
end $$;
revoke all on function public.welcome_invite_new_member() from public, anon, authenticated;
drop trigger if exists welcome_invite_new_member on public.profiles;
create trigger welcome_invite_new_member after insert on public.profiles for each row execute function public.welcome_invite_new_member();

create or replace function public.welcome_line_write(p_newcomer uuid, p_text text) returns void
language plpgsql security definer set search_path = public as $$
declare t text := btrim(regexp_replace(coalesce(p_text, ''), '\s+', ' ', 'g'));
begin
  if t = '' or length(t) > 300 then raise exception 'שורה אחת, עד 300 תווים' using errcode = '22023'; end if;
  update welcome_lines set text = t, written_at = now() where newcomer = p_newcomer and author = auth.uid();
  if not found then raise exception 'אין הזמנה כזו' using errcode = '42501'; end if;
end $$;
revoke all on function public.welcome_line_write(uuid, text) from public, anon;
grant execute on function public.welcome_line_write(uuid, text) to authenticated;

create or replace function public.welcome_lines_for_me() returns table (author uuid, text text, written_at timestamptz)
language sql stable security definer set search_path = public as $$
  select w.author, w.text, w.written_at from welcome_lines w
  join profiles pr on pr.id = w.author and pr.removed_at is null
  where w.newcomer = auth.uid() and w.text is not null
  order by w.written_at;
$$;
revoke all on function public.welcome_lines_for_me() from public, anon;
grant execute on function public.welcome_lines_for_me() to authenticated;
