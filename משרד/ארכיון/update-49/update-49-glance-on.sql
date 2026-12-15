-- לדעת · show ״בית המדרש במבט״ to all members: the existing switch (settings row glance_members, the checkbox in ניהול)
-- Run update-49.sql first, so that the page shows only open discussions. Undo: update-49-glance-off.sql
insert into public.settings (key, value) values ('glance_members', '{"on": true}'::jsonb)
  on conflict (key) do update set value = excluded.value;

select 'glance on' as status;
