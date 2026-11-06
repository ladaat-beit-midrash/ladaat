-- לדעת · update 45: the bridge's daily room 80 -> 40 (it can no longer use up the day's 95 mails); voice messages: the stored text of a recording
--   • bridge_claim: the same function as update 40 with room 40. A member whose mail does not fit today keeps his cursor and gets it tomorrow, as before.
--   • voice_transcripts: the text of a voice message, made once by Gemini on request (site/functions/ai, action "transcribe") and kept, so it is never paid for twice.
--     Read by whoever may read the post; written only by the server.
-- Undo: update-45-revert.sql
create or replace function public.bridge_claim(key text)
returns table (member_id uuid, email text, name text, prev timestamptz, space_id uuid, space_name text, space_kind text,
               thread_id uuid, thread_title text, token text, posts jsonb)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare room int; r record; n int; cut timestamptz := now() - interval '90 seconds';   -- messages close together become one email
begin
  if not public.bridge_key_ok(key) then raise exception 'bad key'; end if;
  if public.is_quiet() then return; end if;
  perform pg_advisory_xact_lock(hashtext('ladaat-mail'));
  room := 40 - coalesce((select c.n from mail_count c where c.day = (now() at time zone 'Asia/Jerusalem')::date), 0);
  if room <= 0 then return; end if;
  create temp table if not exists pg_temp.bclaim (member_id uuid, email text, name text, prev timestamptz, space_id uuid,
    space_name text, space_kind text, thread_id uuid, thread_title text, posts jsonb) on commit drop;
  truncate pg_temp.bclaim;

  for r in select b.member_id as mid, p.email as em, p.name as nm, b.cursor_at as cur
             from mail_bridge b join profiles p on p.id = b.member_id
            where b.enabled and p.email not like '%.invalid' and b.cursor_at < cut
              and not exists (select 1 from auth.users u where u.id = p.id and u.banned_until > now())
            order by b.cursor_at loop
    insert into pg_temp.bclaim
    select r.mid, r.em, r.nm, r.cur, po.space_id, max(sp.name), max(sp.kind), po.thread_id, max(t.title),
           jsonb_agg(jsonb_build_object('by', coalesce(a.name, 'נציג בית המדרש'), 'text', left(po.text, 3000), 'at', po.created_at) order by po.created_at)
      from posts po join spaces sp on sp.id = po.space_id
      left join threads t on t.id = po.thread_id left join profiles a on a.id = po.author
     where po.created_at > r.cur and po.created_at <= cut
       and po.author is distinct from r.mid
       and not po.deleted and po.hidden_at is null and btrim(po.text) <> ''
       and sp.deleted_at is null and (t.id is null or t.deleted_at is null)
       and public.bridge_sees(r.mid, po.space_id)
       and (po.thread_id is null or public.thread_open_to(po.thread_id, r.mid))   -- closed tags (update 33)
     group by po.space_id, po.thread_id;
    get diagnostics n = row_count;
    if n > room then delete from pg_temp.bclaim c where c.member_id = r.mid; continue; end if;   -- not today; his cursor stays
    room := room - n;
    update mail_bridge b set cursor_at = cut where b.member_id = r.mid;
  end loop;

  insert into bridge_tokens (token, member_id, space_id, thread_id)
    select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), c.member_id, c.space_id, c.thread_id from pg_temp.bclaim c
  on conflict (member_id, space_id, tkey) do nothing;
  insert into mail_count (day, n) select (now() at time zone 'Asia/Jerusalem')::date, count(*) from pg_temp.bclaim having count(*) > 0
    on conflict (day) do update set n = mail_count.n + excluded.n;

  return query select c.member_id, c.email, c.name, c.prev, c.space_id, c.space_name, c.space_kind, c.thread_id, c.thread_title, t.token, c.posts
    from pg_temp.bclaim c join bridge_tokens t on t.member_id = c.member_id and t.space_id = c.space_id
     and t.tkey = coalesce(c.thread_id, '00000000-0000-0000-0000-000000000000'::uuid);
end $$;

create table if not exists public.voice_transcripts (
  post_id    uuid not null references public.posts(id) on delete cascade,
  file       text not null,                      -- the storage path of the recording inside the post
  text       text not null,
  by_member  uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (post_id, file)
);
alter table public.voice_transcripts enable row level security;
revoke all on public.voice_transcripts from anon;
revoke insert, update, delete on public.voice_transcripts from authenticated;
grant select on public.voice_transcripts to authenticated;
drop policy if exists "read a transcript of a post I can read" on public.voice_transcripts;
create policy "read a transcript of a post I can read" on public.voice_transcripts for select to authenticated
  using (exists (select 1 from public.posts p where p.id = post_id));

select 'עדכון 45 הותקן' as status;