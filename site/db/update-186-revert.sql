-- undo update-186: the closed-tag conditions leave glance_compute again
do $$
declare d text := pg_get_functiondef('private.glance_compute()'::regprocedure);
begin
  if position('tags_restricted' in d) = 0 then return; end if;
  execute replace(d, ' and not private.tags_restricted(t.tags)', '');
end $$;
revoke all on function private.glance_compute() from public, anon, authenticated;
drop function if exists private.tags_restricted(text[]);
select private.glance_refresh();
