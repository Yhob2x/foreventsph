# Infrastructure

Server configuration for staging and production. **Nothing here is deployed.** Hosting provider, domain and object storage still need owner approval (MASTER_BLUEPRINT OD-01, OD-09).

| Folder | Will contain |
|---|---|
| `backup/` | Encrypted nightly MySQL backup and restore-drill scripts |
| `deploy/` | systemd units (queue worker, scheduler), PHP-FPM pool, deploy runbook |
| `nginx/` | Server blocks for the SPA (`app.<domain>`) and the API (`api.<domain>`) |

The plan is in `../docs/DEPLOYMENT.md`. Files are added once the hosting decision is approved, and each one is tested on staging before use.
