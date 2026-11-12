-- לדעת · ביטול update 97
drop table if exists public.shared_draft_notes;
drop table if exists public.shared_drafts;
drop function if exists public.shared_drafts_guard();
drop function if exists public.shared_draft_notes_guard();
drop function if exists public.draft_member(uuid);
drop function if exists public.month_voices(timestamptz, timestamptz);
drop index if exists public.threads_weekq;
alter table public.threads drop column if exists serial;
alter table public.threads drop column if exists weekq_at;
alter table public.threads drop column if exists behind;
update public.threads set flavors = array(select unnest(flavors) intersect select unnest(array['question', 'idea', 'article', 'open']));
update public.threads set flavor = null where flavor not in ('question', 'idea', 'article', 'open');
alter table public.threads drop constraint if exists threads_flavors_ok;
alter table public.threads add constraint threads_flavors_ok check (flavors <@ array['question', 'idea', 'article', 'open']);
alter table public.threads drop constraint if exists threads_flavor_check;
alter table public.threads add constraint threads_flavor_check check (flavor is null or flavor in ('question', 'idea', 'article', 'open'));
select 'עדכון 97 בוטל' as status;
