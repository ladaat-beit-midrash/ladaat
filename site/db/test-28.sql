-- לדעת · test for update 28; changes nothing (everything inside one transaction that is rolled back)
-- Run after update-28.sql. Each row says what was tried and whether the rules held.
begin;
create temp table out (check_name text, result text) on commit drop;
grant all on out to authenticated, anon;

do $$
declare m uuid := (select id from public.profiles order by joined_at limit 1); s uuid := gen_random_uuid();
begin
  -- a member announces a simcha about himself and wishes mazal tov once
  perform set_config('request.jwt.claims', json_build_object('sub', m, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.simchas (id, member_id, kind, text) values (s, m, 'siyum', 'בדיקה');
  insert into out values ('member announces own simcha', 'ok');
  insert into public.simcha_wishes (simcha_id) values (s);
  insert into out values ('member wishes once', 'ok');
  begin insert into public.simcha_wishes (simcha_id) values (s); insert into out values ('member wishes twice', 'NOT blocked');
  exception when unique_violation then insert into out values ('member wishes twice', 'blocked'); end;
  begin insert into public.simcha_wishes (simcha_id, member_id) values (s, gen_random_uuid()); insert into out values ('wish in another name', 'NOT blocked');
  exception when others then insert into out values ('wish in another name', 'blocked'); end;
  begin update public.profiles set learning_now = repeat('א', 61) where id = m; insert into out values ('learning_now over 60', 'NOT blocked');
  exception when check_violation then insert into out values ('learning_now over 60', 'blocked'); end;
  update public.profiles set learning_now = 'בבא מציעא, פרק שני', no_rank = true where id = m;
  insert into out values ('member sets own learning_now and no_rank', 'ok');
  reset role;

  -- a signed-in person who is not a member (no profile) reads nothing
  perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into out values ('non-member reads simchas', (select case when count(*) = 0 then 'blocked' else 'NOT blocked' end from public.simchas));
  insert into out values ('non-member reads wishes', (select case when count(*) = 0 then 'blocked' else 'NOT blocked' end from public.simcha_wishes));
  begin insert into public.simchas (member_id, kind) values (m, 'other'); insert into out values ('non-member announces', 'NOT blocked');
  exception when others then insert into out values ('non-member announces', 'blocked'); end;
  reset role;

  -- a visitor (anon) reads nothing
  set local role anon;
  begin perform 1 from public.simchas limit 1; insert into out values ('anon reads simchas', 'NOT blocked');
  exception when insufficient_privilege then insert into out values ('anon reads simchas', 'blocked'); end;
  reset role;
end $$;

select * from out;
rollback;
