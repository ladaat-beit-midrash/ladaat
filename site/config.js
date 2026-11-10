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
  // only the changed part redrawn, and search and unread counts by the server (update-62). Step 5 (smallSignIn) stays off for now.
  directWrites: true, liveInPlace: true, partialRedraw: true, serverSearch: true
};
