// the address of the database and its public key; both are public and safe in the browser.
// the secret key never goes here.
window.LADAAT_CONFIG = {
  supabaseUrl: "https://jclvtrmxlqnuxopfcwyv.supabase.co",
  supabaseKey: "sb_publishable_8iCXm5PtCUu-TxK0nATbdQ_zjMdx5Jc",
  // the NetFree reviewers' account is switched off for now (site/db/netfree-off.sql); to bring the button back,
  // add netfreeEmail and netfreePassword here (the password is in site/db/update-5.sql) and run netfree-on.sql
  // PayPal's public "Client ID" (LIVE since 2026-10-28). It is public; the PayPal secret lives only in Supabase.
  // Empty = no PayPal button, and the credits window shows the Bit/PayBox instructions instead.
  // The sandbox ID used for testing was: AesdQBlgKr5yI613Qu_Z--UH3xD8ET0W2fA8mSnPpf99fnZpsaoGQjV-N7UKK8zzNrFuE9eEmU7wsZ_Z
  paypalClientId: "BAAYfUwG6glov_rXK9y6yE7Um3v5RQ7pB1cwxInxnzXtxqV3bUrD63wVwOcyFA1k9Q69kgo5GANO1Zb3CI",
  // phase 2a, on since 8.11.2026 after the staging load test: read the last 90 days, older history on demand. 0 = read everything, as before
  recentDays: 90,
  // phase 2b, steps 1-4, on since 10.11.2026 (Moshe approved; on in staging through the tests): direct writes, the state changed in place,
  // only the changed part redrawn, and search and unread counts by the server (update-62).
  directWrites: true, liveInPlace: true, partialRedraw: true, serverSearch: true,
  // step 5, on since 10.11.2026 (Moshe: only the first read is small, all the history stays within reach): the sign-in reads 3 days, the
  // unread counts come from the server, and the rest comes on demand: older messages on scroll, an old discussion or message from a link,
  // and search over everything. Checked on staging. 0 brings back the 90 days of recentDays at sign-in
  smallSignIn: 3,
  // a member whose line blocks the live connection (a filter) reads a chat or an open discussion through one waiting HTTPS request (the server
  // function livewait, up to 25 seconds, answers only changed yes/no), so a message arrives within about a second. false = the 5-second beat as before
  liveLongPoll: true
};
