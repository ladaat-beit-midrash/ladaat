-- switches off the NetFree reviewers' account: it can no longer sign in (its password had been public in config.js)
update auth.users set banned_until = '2999-01-01' where email = 'netfree@ladaat.invalid';
select email, banned_until from auth.users where email = 'netfree@ladaat.invalid';
