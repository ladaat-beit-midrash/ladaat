-- לדעת · undo update 19: the margin back to 10%, the prepay note removed, and the pool emptied
-- (with no pool row, sales are not capped, as before update 19)
update public.settings
  set value = (value - 'prepay') || jsonb_build_object('margin', 10)
  where key = 'billing';
delete from public.credit_pool where id = 1;
