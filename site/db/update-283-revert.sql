-- ביטול update-283 (תשובה לגשר בלי Reply-To). הפונקציה bridge_reply_token נמחקת; תשובות שכבר נכנסו נשארות כמו כל הודעה באתר.
-- חשוב: אחרי הביטול צריך להחזיר גם את הפונקציה mail הישנה (עם Reply-To), אחרת תשובה למיילי גשר חדשים לא תיכנס (mailbridge ממשיך לעבוד ויתעלם: bridge_reply_token חסרה, והמייל נשמר כמייל רגיל בתיבת האתר).
drop function if exists public.bridge_reply_token(text, text[]);

select 'עדכון 283 בוטל' as status;
