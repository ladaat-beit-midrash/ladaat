-- לדעת · undo of update 51
drop function if exists public.notice_reserve(uuid, int, text, boolean);
drop function if exists public.notice_refund(int);
drop function if exists public.mailbox_call(jsonb);
drop function if exists public.mailbox_result(bigint);
select 'update 51 reverted' as status;
