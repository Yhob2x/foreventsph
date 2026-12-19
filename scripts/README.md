# Scripts

Workspace-level helper scripts (local setup, QA checks, verification):
- `repair-mysql8-port.ps1`: local Windows-only helper to isolate MySQL 8 on TCP 3307 / X Protocol 33070 while leaving XAMPP MariaDB on 3306. Requires an elevated PowerShell session; backs up the MySQL option file before editing and restarts only `MySQL80`.

App-specific scripts live inside each app folder:
- `foreventsph-api/database/local/create-local-mysql.sql`: creates the local MySQL database and user (run once, after editing the password).
