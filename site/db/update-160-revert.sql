-- undoes update-160
grant select on public.ai_cache to authenticated;
drop policy if exists "members read" on public.ai_cache;
create policy "members read" on public.ai_cache for select using (public.is_member());

create or replace function public.tag_propose_do(t uuid, g text, who uuid)
 returns boolean
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare th record; nm text; pid uuid;
begin
  select id, author, title, space_id, tags into th from threads where id = t and deleted_at is null;
  if th.id is null or th.author = who or g = any(coalesce(th.tags, '{}')) then return false; end if;
  if not exists (select 1 from categories c where c.name = g and not c.restricted and not c.married_only) then return false; end if;
  if not public.can_see_space(th.space_id) then return false; end if;
  insert into tag_proposals (thread_id, tag, by_member) values (t, g, who)
    on conflict (thread_id, tag) where status = 'pending' do nothing returning id into pid;
  if pid is null then return true; end if;
  select name into nm from profiles where id = who;
  perform public.note_send(th.author, 'tagprop',
    coalesce(nm, 'מישהו') || ' מציע להוסיף לדיון שלך "' || public.note_plain(th.title, 80) || '" את התגית "' || g || '". אפשר לאשר או לדחות בשורת התגיות. בלי תשובה תוך יומיים, התגית תתווסף מעצמה.',
    jsonb_build_object('s', th.space_id, 't', th.id));
  return true;
end $function$;
