-- undoes update-12.sql (puts back the broken definer mode; only if invoker breaks something)
alter function public.guard_profile() security definer;
