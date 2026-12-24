-- Rights of the database user the running app signs in with (O-14, BR-312). It may add to and read `audit_logs`,
-- but not change or delete rows there, so a hole in the app cannot rewrite the history.
--
-- MySQL cannot take a right away on one table when it was given on the whole database. So the app user gets no right
-- on `foreventsph.*`, only on each table. This script writes those lines from the tables that exist.
--
-- Nothing here is applied yet: hosting is not approved (OD-09). On the server, as the MySQL administrator:
--   1. Create the user once, with its own password:  CREATE USER 'foreventsph_app'@'localhost' IDENTIFIED BY '...';
--   2. Run the migrations with the separate migration user (docs/DEPLOYMENT.md §4.7).
--   3. mysql -N foreventsph < database/production/app-user-grants.sql | mysql
--   4. Check, signed in as foreventsph_app:  UPDATE audit_logs SET action = action WHERE 1 = 0;
--      must answer "UPDATE command denied", and  SHOW GRANTS;  must not list a line ON `foreventsph`.*
-- Repeat step 3 after every release that adds a table: without it the app cannot read the new table.
-- A later clean-up of old audit rows (OD-11) has to run as another user than this one.

SELECT CONCAT(
    'GRANT SELECT, INSERT', IF(table_name = 'audit_logs', '', ', UPDATE, DELETE'),
    ' ON `', table_schema, '`.`', table_name, '` TO ''foreventsph_app''@''localhost'';'
)
FROM information_schema.tables
WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
ORDER BY table_name;
