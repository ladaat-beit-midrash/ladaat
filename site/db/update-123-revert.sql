-- לדעת · ביטול update 123: guard_thread חוזרת לצורה החיה שלפני העדכון (תגית שחבר מוסיף לדיון של אחר נוספת מיד), ובלי ההצעות
select cron.unschedule('ladaat-tag-auto') where exists (select 1 from cron.job where jobname = 'ladaat-tag-auto');
CREATE OR REPLACE FUNCTION public.guard_thread()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is null or public.is_admin() then return new; end if;
  if new.author is distinct from old.author then
    raise exception 'רק כותב השרשור או ההנהלה יכולים לשנות את זה';
  end if;
  if current_setting('ladaat.counting_view', true) is distinct from 'yes' then new.views := old.views; end if;
  new.space_id := old.space_id;
  new.pinned := old.pinned;
  if old.author is distinct from auth.uid() then
    new.title := old.title;
    new.abstract := old.abstract;
    new.kind := old.kind;
    new.flavor := old.flavor;
    new.flavors := old.flavors;
    new.created_at := old.created_at;
    new.tags := coalesce(old.tags, '{}') || coalesce((
      select array_agg(g) from unnest(new.tags) g
      where g <> all (coalesce(old.tags, '{}'))
        and not exists (select 1 from categories c where c.name = g and (c.restricted or c.married_only))), '{}');
  else
    new.tags := coalesce(new.tags, '{}') || coalesce((
      select array_agg(g) from unnest(old.tags) g
      where g <> all (coalesce(new.tags, '{}'))
        and exists (select 1 from categories c where c.name = g and (c.restricted or c.married_only))), '{}');
  end if;
  return new;
end $function$;
revoke execute on function public.guard_thread() from public, anon;
drop function if exists public.tag_proposals_auto();
drop function if exists public.tag_decide(uuid, boolean);
drop function if exists public.tag_proposals_for(uuid);
drop function if exists public.tag_propose(uuid, text);
drop function if exists public.tag_propose_do(uuid, text, uuid);
drop function if exists public.tag_can_decide(uuid);
drop table if exists public.tag_proposals;
select 'עדכון 123 בוטל' as status;
