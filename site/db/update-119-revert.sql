-- לדעת · ביטול update 119: digest_source חוזרת לצורה של update-65 (בלי post_id), והצד יוצא מ-thread_vectors
drop function if exists public.digest_source(timestamptz, timestamptz);
create function public.digest_source(p_from timestamptz, p_to timestamptz)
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
alter table public.thread_vectors drop column if exists side_from;
alter table public.thread_vectors drop column if exists side;
select 'עדכון 119 בוטל' as status;
