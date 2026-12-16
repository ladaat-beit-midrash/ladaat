-- update-273: ״בלי לציין את שמי״ (משה, 16.12.2026). לאתר הניסיון בלבד.
-- posts.asked_hidden: מי שביקש מעוזר AI לכתוב הודעה בשרשור יכול לבקש שהשם שלו לא יוצג. האתר מצייר ״לבקשת חבר״ במקום השם.
-- asked_by נשאר בטבלה בכוונה: ההרשאות (מחיקת הודעת AI בידי מי שביקש, update-236), הבדיקה של נשואים (update-251, update-261)
-- וספירת ״הודעות של אחרים״ (update-47) נשענות עליו. לכן השם נשמר, וההסתרה היא בתצוגה ובטקסט ההודעה.
alter table public.posts add column if not exists asked_hidden boolean not null default false;
