-- לדעת · update 46: a reply that comes by the mail bridge notifies the thread's followers, as a reply written on the site does.
-- bridge_post is the same as in update-40, plus the notifications. Undo: update-46-revert.sql
create or replace function public.bridge_post(key text, tok text, from_addr text, msg text, body text, dry boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare tk bridge_tokens; pr profiles; txt text := left(btrim(coalesce(body, '')), 4000); why text; new_id uuid;
begin
  if not public.bridge_key_ok(key) then raise exception 'bad key'; end if;
  if not dry then
    insert into bridge_seen (msg) values (left(msg, 300)) on conflict do nothing;
    if not found then return jsonb_build_object('ok', false, 'reason', 'dup'); end if;
  elsif exists (select 1 from bridge_seen where bridge_seen.msg = left(bridge_post.msg, 300)) then
    return jsonb_build_object('ok', false, 'reason', 'dup');
  end if;

  select * into tk from bridge_tokens where token = tok;
  if not found then why := 'הכתובת לא מוכרת';
  else
    select * into pr from profiles where id = tk.member_id;
    if not tk.active or not exists (select 1 from mail_bridge b where b.member_id = tk.member_id and b.enabled) then why := 'הגשר כבוי';
    elsif exists (select 1 from auth.users u where u.id = tk.member_id and u.banned_until > now()) then why := 'החבר חסום';
    elsif lower(btrim(from_addr)) is distinct from lower(pr.email) then why := 'השולח אינו כתובת החבר';
    elsif not public.bridge_sees(tk.member_id, tk.space_id) then why := 'החבר כבר לא במרחב';
    elsif tk.thread_id is not null and not exists (select 1 from threads t where t.id = tk.thread_id and t.space_id = tk.space_id and t.deleted_at is null) then why := 'השרשור נמחק';
    elsif tk.thread_id is not null and not public.thread_open_to(tk.thread_id, tk.member_id) then why := 'תגית סגורה';
    elsif txt = '' then why := 'הודעה ריקה';
    elsif (select count(*) from posts where author = tk.member_id and via_mail and created_at > now() - interval '1 hour') >= 10
       or (select count(*) from posts where author = tk.member_id and via_mail and created_at > now() - interval '1 day') >= 40 then why := 'יותר מדי הודעות';
    end if;
  end if;

  if why is not null then
    if not dry then
      insert into bridge_events (kind, member_id, space_id, reason, who) values ('refused', tk.member_id, tk.space_id, why, left(from_addr, 120));
    end if;
    return jsonb_build_object('ok', false, 'reason', why);
  end if;
  if not dry then
    insert into posts (space_id, thread_id, author, text, via_mail) values (tk.space_id, tk.thread_id, tk.member_id, txt, true) returning id into new_id;
    -- the thread's followers hear about it, except the writer and whoever can no longer see the thread
    if tk.thread_id is not null then
      insert into notifications (to_member, kind, text, target, from_member)
      select f.member_id, 'follow', pr.name || ' כתב בדיון שאתה עוקב אחריו: "' || t.title || '"',
             jsonb_build_object('s', tk.space_id, 't', tk.thread_id, 'p', new_id), tk.member_id
        from follows f join threads t on t.id = f.thread_id
       where f.thread_id = tk.thread_id and f.following and f.member_id <> tk.member_id
         and public.bridge_sees(f.member_id, tk.space_id) and public.thread_open_to(tk.thread_id, f.member_id);
    end if;
    update bridge_tokens set last_used_at = now() where token = tok;
    insert into bridge_events (kind, member_id, space_id, reason, who) values ('posted', tk.member_id, tk.space_id, null, left(from_addr, 120));
    delete from bridge_events where id < (select max(id) - 500 from bridge_events);
    delete from bridge_seen where at < now() - interval '60 days';
  end if;
  return jsonb_build_object('ok', true, 'member', tk.member_id, 'space', tk.space_id, 'thread', tk.thread_id);
end $$;
revoke all on function public.bridge_post(text, text, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.bridge_post(text, text, text, text, text, boolean) to service_role;
