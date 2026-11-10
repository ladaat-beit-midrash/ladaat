-- לדעת · update 65: the monthly learning summary ("מה למדנו החודש")
-- Once a month the AI function writes one summary of the public forums for everyone: the main topics, the threads that connect
-- the learners' words, and a section on the faith questions raised in the general forum. It is stored once and every member reads it.
--   • digest_source(from, to) is the only way the content reaches the function: public forums only, never a chat, a circle, a married-only
--     place or tag, a restricted (closed) tag, a deleted or hidden message, or a deleted discussion. For the function's service role only.
--   • monthly_digests holds one row a month. Members read rows that are not hidden; the management reads all, and may edit or hide (digest_admin_set).

create table if not exists public.monthly_digests (
  period     text primary key check (period ~ '^\d{4}-\d{2}$'),
  data       jsonb not null,
  hidden     boolean not null default false,
  made_at    timestamptz not null default now(),
  edited_by  uuid references public.profiles(id),
  edited_at  timestamptz
);
alter table public.monthly_digests enable row level security;
drop policy if exists digests_read on public.monthly_digests;
create policy digests_read on public.monthly_digests for select to authenticated
  using (not hidden or coalesce((select p.is_admin from public.profiles p where p.id = auth.uid()), false));
revoke insert, update, delete on public.monthly_digests from anon, authenticated;
grant select on public.monthly_digests to authenticated;

-- the public discussion of a period, for the summary only
create or replace function public.digest_source(p_from timestamptz, p_to timestamptz)
returns table (thread_id uuid, title text, forum text, general boolean, author text, by_ai boolean, at timestamptz, body text)
language sql stable security definer set search_path = public as $$
  select th.id, th.title, coalesce(nullif(sp.name, ''), 'הפורום הכללי'), sp.slug = 'general',
         coalesce(pr.name, ''), po.by_ai, po.created_at, left(po.text, 1500)
  from posts po
  join threads th on th.id = po.thread_id
  join spaces sp on sp.id = po.space_id
  left join profiles pr on pr.id = po.author
  where po.created_at >= p_from and po.created_at < p_to
    and sp.kind = 'forum' and sp.is_public and not sp.fixed and not sp.married_only and sp.circle is null and sp.deleted_at is null
    and th.deleted_at is null
    and not po.deleted and po.hidden_at is null
    and not public.tags_married(th.tags)
    and not exists (select 1 from categories c where c.restricted and c.name = any(th.tags))
    and length(trim(po.text)) > 0
  order by th.id, po.created_at;
$$;
revoke all on function public.digest_source(timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.digest_source(timestamptz, timestamptz) to service_role;

-- the management edits the words or hides a month
create or replace function public.digest_admin_set(p_period text, p_data jsonb, p_hidden boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not coalesce((select p.is_admin from profiles p where p.id = auth.uid()), false) then
    raise exception 'הנהלת בית המדרש בלבד';
  end if;
  update monthly_digests set
    data = coalesce(p_data, data), hidden = coalesce(p_hidden, hidden), edited_by = auth.uid(), edited_at = now()
  where period = p_period;
end $$;
revoke all on function public.digest_admin_set(text, jsonb, boolean) from public, anon;
grant execute on function public.digest_admin_set(text, jsonb, boolean) to authenticated;

-- the management asks for a new version of a month: the row goes, and the next visit writes it again
create or replace function public.digest_admin_redo(p_period text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not coalesce((select p.is_admin from profiles p where p.id = auth.uid()), false) then
    raise exception 'הנהלת בית המדרש בלבד';
  end if;
  delete from monthly_digests where period = p_period;
end $$;
revoke all on function public.digest_admin_redo(text) from public, anon;
grant execute on function public.digest_admin_redo(text) to authenticated;
