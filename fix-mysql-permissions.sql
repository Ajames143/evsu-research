-- Run this in phpMyAdmin SQL tab OR mysql CLI after restarting with skip-grant-tables
-- 1. Grant root access from localhost and 127.0.0.1
GRANT ALL PRIVILEGES ON *.* TO 'root'@'localhost' IDENTIFIED BY '' WITH GRANT OPTION;
GRANT ALL PRIVILEGES ON *.* TO 'root'@'127.0.0.1' IDENTIFIED BY '' WITH GRANT OPTION;
FLUSH PRIVILEGES;

-- 2. Verify it worked
SELECT user, host FROM mysql.user WHERE user = 'root';
