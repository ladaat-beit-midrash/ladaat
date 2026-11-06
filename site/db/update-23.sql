-- ============================================================================
-- לדעת · update 23: invitations go out by email (through the "mail" function, from the site's Gmail)
--   • a new invitation calls the function at once; a sweep every 10 minutes catches any that waited
--     (Shabbat and Yom Tov: mail_call does nothing then, so they go out after havdalah);
--   • the subject is kept with the invitation; mailed_at makes sure each goes out only once.
-- Undo: update-23-revert.sql
-- ============================================================================

alter table public.invitations add column if not exists subject text;
alter table public.invitations add column if not exists mailed_at timestamptz;
-- invitations made before this update are not emailed now
update public.invitations set mailed_at = now() where mailed_at is null;

-- hands the function the invitations waiting to be emailed, and marks them as taken
create or replace function public.mail_invites(key text)
returns table (id uuid, email text, subject text, note text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare room int;
begin
  if key is null or key <> (select decrypted_secret from vault.decrypted_secrets where name = 'mail_hook_key') then
    raise exception 'bad key';
  end if;
  room := 95 - coalesce((select n from mail_count where day = (now() at time zone 'Asia/Jerusalem')::date), 0);
  if room <= 0 then return; end if;
  return query
  with picked as (
    select i.id from invitations i
     where i.status = 'sent' and i.mailed_at is null and i.created_at > now() - interval '14 days'
     order by i.created_at limit room for update skip locked),
  done as (
    update invitations i set mailed_at = now() from picked where i.id = picked.id
    returning i.id, i.email, i.subject, i.note)
  select * from done;
  get diagnostics room = row_count;
  if room > 0 then
    insert into mail_count (day, n) values ((now() at time zone 'Asia/Jerusalem')::date, room)
    on conflict (day) do update set n = mail_count.n + excluded.n;
  end if;
end $$;

-- if the email was refused, the invitation waits for the next try
create or replace function public.mail_uninvite(key text, inv uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if key is null or key <> (select decrypted_secret from vault.decrypted_secrets where name = 'mail_hook_key') then
    raise exception 'bad key';
  end if;
  update invitations set mailed_at = null where id = inv;
  update mail_count set n = greatest(n - 1, 0) where day = (now() at time zone 'Asia/Jerusalem')::date;
end $$;
revoke all on function public.mail_invites(text) from public, anon, authenticated;
revoke all on function public.mail_uninvite(text, uuid) from public, anon, authenticated;
grant execute on function public.mail_invites(text) to service_role;
grant execute on function public.mail_uninvite(text, uuid) to service_role;

create or replace function public.mail_on_invite() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'sent' and new.mailed_at is null then perform mail_call('invite'); end if;
  return new;
end $$;
drop trigger if exists mail_on_invite on public.invitations;
create trigger mail_on_invite after insert on public.invitations for each row execute function public.mail_on_invite();

select cron.schedule('ladaat-mail-invites', '*/10 * * * *', $$
  select public.mail_call('invite') where exists (
    select 1 from public.invitations where status = 'sent' and mailed_at is null and created_at > now() - interval '14 days')
$$);

select 'עדכון 23 הותקן' as status;
