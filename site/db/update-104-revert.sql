-- לדעת · ביטול update 104: פונקציה חדשה ב-public שוב נפתחת ל-anon ול-PUBLIC מעצמה, כמו לפני
alter default privileges for role postgres grant execute on functions to public;
alter default privileges for role postgres in schema private revoke execute on functions from public;
alter default privileges for role postgres in schema extensions revoke execute on functions from public;
alter default privileges for role postgres in schema storage revoke execute on functions from public;
do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'delta') then
    execute 'alter default privileges for role postgres in schema delta revoke execute on functions from public';
  end if;
end $$;
alter default privileges for role postgres in schema public grant execute on functions to anon;
