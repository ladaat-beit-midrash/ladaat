טיוטת תיקון: update-124, שדות של כותב השרשור.
Write a PostgreSQL migration file (Supabase) named update-124.sql, and its revert file, for this verified bug:

The table public.threads has an UPDATE policy "members update threads they see" (USING can_see_space(space_id)), so any member may update any thread they can see. An existing BEFORE UPDATE trigger guard_thread() restores author-only columns for non-authors (title, abstract, kind, flavor, flavors, created_at, tags...), but NOT these four, which only the thread's author (or an admin) may change:
- behind text: the author's optional "how the idea was born" line (<= 600 chars)
- weekq_at timestamptz: the author shows their open question as "question of the week" at the top of the home page
- serial jsonb: a chapter in a serialized book
- faces boolean: the thread is shown in "seventy faces" mode
Verified on staging: a plain member could set weekq_at on another member's thread.

Requirements:
- Do NOT modify guard_thread (another worker is changing it). Add a NEW trigger function public.guard_thread_owner_fields() and a BEFORE UPDATE trigger guard_thread_owner_fields on public.threads.
- Logic: if auth.uid() is null (server/cron) or public.is_admin() → return new unchanged. If old.author is distinct from auth.uid() → new.behind := old.behind; new.weekq_at := old.weekq_at; new.serial := old.serial; new.faces := old.faces. Return new.
- security definer is NOT needed; set search_path = public; language plpgsql.
- Idempotent: create or replace function; drop trigger if exists before create trigger.
- File header comment in Hebrew (2-4 lines): what and why, "אפשר להריץ פעמיים. ביטול: update-124-revert.sql". End with: select 'עדכון 124 הותקן' as status;
- Revert file: drop trigger if exists, drop function if exists, and select 'עדכון 124 בוטל' as status;
Output both files, each in its own ```sql block, the first preceded by a line "-- update-124.sql" and the second by "-- update-124-revert.sql". Nothing else.
