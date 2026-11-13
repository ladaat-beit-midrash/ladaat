-- לדעת · ביטול update 110: the gate back to update-108 (one key, no key_n)
drop function if exists public.ai_gemini_take(uuid, text, text, boolean, boolean, int, int, jsonb, int);
create or replace function public.ai_gemini_take(p_member uuid, p_kind text, p_model text, p_auto boolean, p_bg boolean,
  p_tokens int, p_member_cap int, p_lim jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  d timestamptz := (date_trunc('day', now() at time zone 'America/Los_Angeles') at time zone 'America/Los_Angeles');
  rpd int := coalesce((p_lim->>'rpd')::int, 450);   rpm int := coalesce((p_lim->>'rpm')::int, 8);
  tpm int := coalesce((p_lim->>'tpm')::int, 200000);
  daily int := coalesce((p_lim->>'daily')::int, 450); reserve int := coalesce((p_lim->>'reserve')::int, 80);
  per_min int := coalesce((p_lim->>'perMinute')::int, 8); auto_daily int := coalesce((p_lim->>'autoDaily')::int, 250);
  m_day int; m_min int; m_tok bigint; total int; all_min int; auto_day int; mine int; new_id bigint; why text;
begin
  perform pg_advisory_xact_lock(hashtext('ai_gemini_take'));
  delete from ai_gemini_calls where at < now() - interval '3 days';
  delete from ai_gemini_refused where at < now() - interval '3 days';
  select count(*) filter (where model = p_model and at >= d),
         count(*) filter (where model = p_model and at > now() - interval '1 minute'),
         coalesce(sum(tokens) filter (where model = p_model and at > now() - interval '1 minute'), 0),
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
    insert into ai_gemini_refused (model, kind, why, auto) values (p_model, left(coalesce(p_kind, ''), 40), why, p_auto or p_bg);
    return jsonb_build_object('ok', false, 'why', why);
  end if;
  insert into ai_gemini_calls (model, member, kind, auto, tokens) values (p_model, p_member, left(p_kind, 40), p_auto or p_bg, greatest(0, p_tokens))
    returning id into new_id;
  return jsonb_build_object('ok', true, 'id', new_id);
end $$;
revoke all on function public.ai_gemini_take(uuid, text, text, boolean, boolean, int, int, jsonb) from public, anon, authenticated;
grant execute on function public.ai_gemini_take(uuid, text, text, boolean, boolean, int, int, jsonb) to service_role;

alter table public.ai_gemini_calls drop column if exists key_n, drop column if exists n_keys;
alter table public.ai_gemini_refused drop column if exists key_n;
select 'עדכון 110 בוטל' as status;
