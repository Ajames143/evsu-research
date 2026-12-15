-- 116_unlink_admin_faculty_profile.sql
-- Removes the link migration 113 set between the ORME Head's admin login
-- (administrator@evsu.edu.ph) and their faculty profile.
--
-- ORME decided on 2026-12-13 that the admin login may verify the research the
-- same person files on their faculty login (jastenkenneth.trecene@evsu.edu.ph):
-- the office has no other verifier. With the link gone, the verification page
-- treats those records like any other researcher's.
--
-- The column and the rule that reads it stay: linking any login to a faculty
-- profile again restores the no-self-verification check for it.
UPDATE users u
  JOIN faculty f ON f.id = u.linked_faculty_id
  JOIN users fu ON fu.id = f.user_id
   SET u.linked_faculty_id = NULL
 WHERE u.email = 'administrator@evsu.edu.ph'
   AND fu.email = 'jastenkenneth.trecene@evsu.edu.ph';
