-- update-268-revert: מחזיר את הכללים, את שלוש הפונקציות ואת האינדקסים בדיוק כמו שהיו לפני update-268 (הביטויים נלקחו מהמסד באתר הניסיון לפני ההתקנה).
begin;
alter policy "closed tags hide notes" on public.notifications using (
  ((COALESCE((target ->> 't'::text), ''::text) !~ '^[0-9a-f-]{36}$'::text) OR private.sees_thread(((target ->> 't'::text))::uuid)));
alter policy "notes of removed items are hidden" on public.notifications using ((NOT note_hidden(target)));
alter policy "notes of unseen spaces are hidden" on public.notifications using (
  ((COALESCE((target ->> 's'::text), ''::text) !~ '^[0-9a-f-]{36}$'::text) OR can_see_space(((target ->> 's'::text))::uuid)));
alter policy "chat partners see reads" on public.reads using (
  ((key ~~ 's:%'::text) AND (EXISTS ( SELECT 1
   FROM ((spaces sp
     JOIN space_members mine ON (((mine.space_id = sp.id) AND (mine.member_id = ( SELECT auth.uid() AS uid)))))
     JOIN space_members theirs ON (((theirs.space_id = sp.id) AND (theirs.member_id = reads.member_id))))
  WHERE (((sp.id)::text = substr(reads.key, 3)) AND (sp.kind = 'chat'::text) AND (NOT sp.is_public) AND (sp.deleted_at IS NULL))))));
alter policy "reads of unseen chats are hidden" on public.reads using (
  ((key !~~ 's:%'::text) OR (substr(key, 3) !~ '^[0-9a-f-]{36}$'::text) OR can_see_space((substr(key, 3))::uuid)));

create or replace function private.sees_thread(tid uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select public.thread_open_to(tid, auth.uid());
$$;
create or replace function public.can_see_space(s uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select public.is_member() and exists (
    select 1 from spaces sp
    where sp.id = s and sp.deleted_at is null
      and (not sp.married_only or public.married_ok(auth.uid()))
      and (
        sp.is_public
        or exists (select 1 from space_members m where m.space_id = sp.id and m.member_id = auth.uid())
        or (sp.fixed and exists (select 1 from profiles p where p.id = auth.uid() and p.is_inner))
      ));
$$;
create or replace function public.note_hidden(target jsonb) returns boolean
  language sql stable security definer set search_path = public as $$
  select (coalesce(target->>'t', '') ~ '^[0-9a-f-]{36}$' and public.thread_hidden((target->>'t')::uuid))
      or (coalesce(target->>'s', '') ~ '^[0-9a-f-]{36}$' and public.space_hidden((target->>'s')::uuid))
      or (coalesce(target->>'p', '') ~ '^[0-9a-f-]{36}$' and public.post_hidden((target->>'p')::uuid));
$$;

drop index if exists public.threads_deleted_idx;
drop index if exists public.posts_hidden_idx;
drop index if exists public.spaces_deleted_idx;
drop function if exists private.deleted_spaces();
drop function if exists private.hidden_posts();
commit;
select 'עדכון 268 בוטל' as status;
