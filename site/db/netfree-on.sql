-- switches the NetFree reviewers' account back on
update auth.users set banned_until = null where email = 'netfree@ladaat.invalid';
select email, banned_until from auth.users where email = 'netfree@ladaat.invalid';
