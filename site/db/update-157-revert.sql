-- revert update-157: the welcome stops. The chats and messages already written stay (they are the members' own); only the record goes
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') and exists (select 1 from cron.job where jobname = 'ladaat-ai-welcome') then
    perform cron.unschedule('ladaat-ai-welcome');
  end if;
end $$;
drop function if exists public.welcome_call();
drop function if exists public.welcome_due(text, int);
drop table if exists public.ai_welcome;
select 'עדכון 157 בוטל' as status;
