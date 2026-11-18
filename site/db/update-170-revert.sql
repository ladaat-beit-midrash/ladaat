-- undoes update-170 (the screenshots already saved stay in the bucket, unreadable to all but the service)
drop policy if exists "ladaat add bugshot" on storage.objects;
drop policy if exists "ladaat read bugshot" on storage.objects;
drop policy if exists "ladaat remove bugshot" on storage.objects;
drop function if exists public.can_add_bugshot(text);
drop trigger if exists write_rate on public.contacts;
create trigger write_rate before insert on public.contacts for each row execute function public.write_rate('created_by', '5', '20');
