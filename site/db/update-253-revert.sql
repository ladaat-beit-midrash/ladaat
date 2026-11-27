-- undo update-253: the conversations with the office are lost. The map stays in its new shape (step 1 of the page reads it as well:
-- it shows the departments and their sub-departments); office_tasks and its tasks are not touched.
drop table if exists public.office_chat;
