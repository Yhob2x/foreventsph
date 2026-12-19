-- =====================================================================
-- foreventsPh — LOCAL DEVELOPMENT database and least-privilege user.
--
-- Run ONCE as a MySQL administrator on your own machine, e.g.:
--   "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe" -u root -p < database\local\create-local-mysql.sql
-- or paste it into MySQL Workbench.
--
-- BEFORE RUNNING: replace CHANGE_ME_LOCAL_PASSWORD (both places) with a
-- password of your choice, then put the same value in .env as DB_PASSWORD.
-- Do not commit the edited file or your .env.
--
-- Not for staging/production: those get separate users, passwords and
-- privileges (see docs/DEPLOYMENT.md).
-- =====================================================================

CREATE DATABASE IF NOT EXISTS foreventsph
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

-- Separate empty database for running the test suite against MySQL (optional).
CREATE DATABASE IF NOT EXISTS foreventsph_testing
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE USER IF NOT EXISTS 'foreventsph'@'localhost' IDENTIFIED BY 'CHANGE_ME_LOCAL_PASSWORD';
CREATE USER IF NOT EXISTS 'foreventsph'@'127.0.0.1' IDENTIFIED BY 'CHANGE_ME_LOCAL_PASSWORD';

-- Privileges limited to the foreventsPh databases (no global grants).
GRANT ALL PRIVILEGES ON foreventsph.* TO 'foreventsph'@'localhost';
GRANT ALL PRIVILEGES ON foreventsph.* TO 'foreventsph'@'127.0.0.1';
GRANT ALL PRIVILEGES ON foreventsph_testing.* TO 'foreventsph'@'localhost';
GRANT ALL PRIVILEGES ON foreventsph_testing.* TO 'foreventsph'@'127.0.0.1';

FLUSH PRIVILEGES;
