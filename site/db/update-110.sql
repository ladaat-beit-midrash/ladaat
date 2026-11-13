-- לדעת · update 110: the Gemini gate counts per key (13.11.2026, Moshe: more Gemini keys)
-- The functions may now hold several keys: GEMINI_API_KEY, GEMINI_API_KEY_2, GEMINI_API_KEY_3 ... (site\set-gemini.ps1 adds one).
-- IMPORTANT: Google's free quota belongs to the Google Cloud project, not to the key. A second key helps only when it comes from a
-- different project (in AI Studio: "Create API key" → "Create API key in new project"), or from another Google account.
-- 1. ai_gemini_calls and ai_gemini_refused learn which key a call took (key_n: 1 = GEMINI_API_KEY, 2 = _2 ...), and how many keys the
--    function held then (n_keys), so the manager's check knows the whole day.
-- 2. ai_gemini_take takes p_key: the model's own limits (a day, a minute, the tokens of a minute) are counted for that key alone;
--    the site's day, the reserve, the automatic tasks' cap and the minute of the whole site come in p_lim already summed over the keys
--    (the functions multiply them), and a member's own cap counts all keys together.
--    The old form (without p_key) stays, as key 1, for a function not yet deployed again.
-- Can run twice. Undo: update-110-revert.sql (back to update-108).

alter table public.ai_gemini_calls add column if not exists key_n smallint not null default 1, add column if not exists n_keys smallint not null default 1;
alter table public.ai_gemini_refused add column if not exists key_n smallint not null default 1;

create or replace function public.ai_gemini_take(p_member uuid, p_kind text, p_model text, p_auto boolean, p_bg boolean,
  p_tokens int, p_member_cap int, p_lim jsonb, p_key int) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  d timestamptz := (date_trunc('day', now() at time zone 'America/Los_Angeles') at time zone 'America/Los_Angeles');
  k smallint := greatest(1, least(coalesce(p_key, 1), 20));
  rpd int := coalesce((p_lim->>'rpd')::int, 450);   rpm int := coalesce((p_lim->>'rpm')::int, 8);
  tpm int := coalesce((p_lim->>'tpm')::int, 200000);
  daily int := coalesce((p_lim->>'daily')::int, 450); reserve int := coalesce((p_lim->>'reserve')::int, 80);
  per_min int := coalesce((p_lim->>'perMinute')::int, 8); auto_daily int := coalesce((p_lim->>'autoDaily')::int, 250);
  nk smallint := greatest(1, least(coalesce((p_lim->>'keys')::int, 1), 20));
  m_day int; m_min int; m_tok bigint; total int; all_min int; auto_day int; mine int; new_id bigint; why text;
begin
  perform pg_advisory_xact_lock(hashtext('ai_gemini_take'));
  delete from ai_gemini_calls where at < now() - interval '3 days';
  delete from ai_gemini_refused where at < now() - interval '3 days';
  select count(*) filter (where model = p_model and key_n = k and at >= d),
         count(*) filter (where model = p_model and key_n = k and at > now() - interval '1 minute'),
         coalesce(sum(tokens) filter (where model = p_model and key_n = k and at > now() - interval '1 minute'), 0),
         count(*) filter (where at >= d),
         count(*) filter (where at > now() - interval '1 minute'),
         count(*) filter (where auto and at >= d),
         count(*) filter (where not auto and member = p_member and at >= d)
    into m_day, m_min, m_tok, total, all_min, auto_day, mine
    from ai_gemini_calls where at >= least(d, now() - interval '1 minute');
  if m_day >= rpd then why := 'model_day';
  elsif p_tokens > tpm then return jsonb_build_object('ok', false, 'why', 'too_big');
  elsif m_min >= rpm or all_min >= per_min or m_tok + p_tokens > tpm then return jsonb_build_object('ok', false, 'why', 'busy');
  elsif p_auto or p_bg then   -- a job in the background is always an automatic task
    if total >= daily or auto_day >= auto_daily then why := 'quota';
    elsif p_bg and (m_min >= rpm - 2 or all_min >= per_min - 2) then return jsonb_build_object('ok', false, 'why', 'busy');
    end if;
  elsif total >= daily - reserve then why := 'quota';
  end if;
  if why is null and coalesce(p_member_cap, 0) > 0 and mine >= p_member_cap then why := 'member'; end if;
  if why is not null then
    insert into ai_gemini_refused (model, kind, why, auto, key_n) values (p_model, left(coalesce(p_kind, ''), 40), why, p_auto or p_bg, k);
    return jsonb_build_object('ok', false, 'why', why);
  end if;
  insert into ai_gemini_calls (model, member, kind, auto, tokens, key_n, n_keys)
    values (p_model, p_member, left(p_kind, 40), p_auto or p_bg, greatest(0, p_tokens), k, nk)
    returning id into new_id;
  return jsonb_build_object('ok', true, 'id', new_id);
end $$;
revoke all on function public.ai_gemini_take(uuid, text, text, boolean, boolean, int, int, jsonb, int) from public, anon, authenticated;
grant execute on function public.ai_gemini_take(uuid, text, text, boolean, boolean, int, int, jsonb, int) to service_role;

-- the old form, for a function that was not deployed again yet: key 1
create or replace function public.ai_gemini_take(p_member uuid, p_kind text, p_model text, p_auto boolean, p_bg boolean,
  p_tokens int, p_member_cap int, p_lim jsonb) returns jsonb
language sql volatile security definer set search_path = public as $$
  select public.ai_gemini_take(p_member, p_kind, p_model, p_auto, p_bg, p_tokens, p_member_cap, p_lim, 1);
$$;
revoke all on function public.ai_gemini_take(uuid, text, text, boolean, boolean, int, int, jsonb) from public, anon, authenticated;
grant execute on function public.ai_gemini_take(uuid, text, text, boolean, boolean, int, int, jsonb) to service_role;

-- the reserve of עוזר AI: קוד אתי (update-99) counts the strong model on all keys
create or replace function public.guard_model_used(key text, p_model text) returns int
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.guard_key_ok(key) then raise exception 'bad key'; end if;
  return (select count(*)::int from ai_gemini_calls where model = p_model
    and at >= (date_trunc('day', now() at time zone 'America/Los_Angeles') at time zone 'America/Los_Angeles'));
end $$;

select 'עדכון 110 הותקן' as status;
