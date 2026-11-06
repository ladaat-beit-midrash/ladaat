-- ============================================================================
-- לדעת · update 15: a join application and its recommenders are saved in one step
-- Before this, the site wrote the application and then each recommender separately; a failure
-- in the middle left an application without its recommenders. Now one call does all of it,
-- and any failure undoes the whole call.
-- security invoker on purpose: the caller's own rules (RLS) still decide, exactly as before
-- ("anyone applies", and recommenders only on a fresh application, update-13 L6).
-- Undo: update-15-revert.sql
-- ============================================================================

create or replace function public.apply_to_join(app jsonb, recommenders uuid[]) returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  new_id uuid := coalesce((app->>'id')::uuid, gen_random_uuid());
  r uuid;
begin
  insert into applications (id, name, email, title, bio, background, photo_url, prefs, invite_id)
  values (new_id, app->>'name', app->>'email', coalesce(app->>'title', ''), app->>'bio', coalesce(app->>'background', ''),
          app->>'photo_url', coalesce(app->'prefs', '{}'::jsonb), (app->>'invite_id')::uuid);
  foreach r in array coalesce(recommenders, '{}') loop
    insert into app_recommenders (app_id, member_id) values (new_id, r);
  end loop;
  return new_id;
end $$;
revoke all on function public.apply_to_join(jsonb, uuid[]) from public;
grant execute on function public.apply_to_join(jsonb, uuid[]) to anon, authenticated;
