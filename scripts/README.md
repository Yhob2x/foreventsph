# Scripts

Helper scripts (local setup, QA checks, verification):
- `dev.php`: `composer dev` runs the app server (:8000), the queue worker and Vite together.
- `repair-mysql8-port.ps1`: local Windows-only helper to isolate MySQL 8 on TCP 3307 / X Protocol 33070 while leaving XAMPP MariaDB on 3306. Requires an elevated PowerShell session; backs up the MySQL option file before editing and restarts only `MySQL80`.

Elsewhere:
- `database/local/create-local-mysql.sql`: creates the local MySQL database and user (run once, after editing the password).
- `database/production/app-user-grants.sql`: writes the rights of the production app user, without the right to change or delete audit log rows. Not used until hosting is approved.
