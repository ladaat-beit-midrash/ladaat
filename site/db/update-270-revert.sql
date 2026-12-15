-- update-270-revert: מסיר את הברכות: הטבלה, שתי הפונקציות וההצטרפות לזמן אמת.
begin;
do $$ begin
  if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'greetings') then
    alter publication supabase_realtime drop table public.greetings;
  end if;
end $$;
drop function if exists public.greeting_send(uuid, text, text);
drop function if exists public.greeting_send(uuid, text);
drop function if exists public.greeting_inbox();
drop table if exists public.greetings;
commit;
select 'עדכון 270 בוטל' as status;
