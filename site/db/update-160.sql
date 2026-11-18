-- update-160 (scan-core, 18.11.2026): two permission holes found in the full scan.
-- 1. ai_cache: every member could read the whole cache straight from the table (select * from ai_cache). The cache holds answers
--    the AI made from one thread ("views", "faces"), so the text of a married-only thread, or of a closed-tag thread, reached a single member.
--    No page reads the table: only the ai function, with the server key. So the members' read rule goes.
drop policy if exists "members read" on public.ai_cache;
revoke all on public.ai_cache from anon, authenticated;

-- 2. tag_propose: a member could propose a tag on a thread he cannot see (married-only or closed tag), as long as he saw its forum.
--    The author then got a note from him. Now the thread itself must be open to him.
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
  if not public.can_see_space(th.space_id) or not public.thread_open_to(th.id, who) then return false; end if;
  insert into tag_proposals (thread_id, tag, by_member) values (t, g, who)
    on conflict (thread_id, tag) where status = 'pending' do nothing returning id into pid;
  if pid is null then return true; end if;   -- already proposed: nothing more to say
  select name into nm from profiles where id = who;
  perform public.note_send(th.author, 'tagprop',
    coalesce(nm, 'מישהו') || ' מציע להוסיף לדיון שלך "' || public.note_plain(th.title, 80) || '" את התגית "' || g || '". אפשר לאשר או לדחות בשורת התגיות. בלי תשובה תוך יומיים, התגית תתווסף מעצמה.',
    jsonb_build_object('s', th.space_id, 't', th.id));
  return true;
end $function$;
