-- undoes update-162 (the page then gets no typing note in private chats until the site goes back too)
drop policy if exists "typing chat members listen" on realtime.messages;
drop policy if exists "typing chat members send" on realtime.messages;
