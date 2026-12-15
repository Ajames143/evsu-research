-- Panel notifications now open the member's own assignment list
-- (/reviews?tab=mine). Point the ones already sent there too, so an older
-- "Review assignment" notice no longer lands a coordinator on the submissions view.
UPDATE notifications
   SET link = '/reviews?tab=mine'
 WHERE link = '/reviews'
   AND title IN ('Review assignment', 'Review Due Soon', 'Review Overdue');
