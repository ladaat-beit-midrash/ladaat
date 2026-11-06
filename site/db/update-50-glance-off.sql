-- לדעת · hide ״בית המדרש במבט״ from the members again (only the management sees it)
insert into public.settings (key, value) values ('glance_members', '{"on": false}'::jsonb)
  on conflict (key) do update set value = excluded.value;

select 'glance off' as status;
