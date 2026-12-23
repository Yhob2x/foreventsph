# Infrastructure

Server configuration for staging and production. **Nothing here is deployed.** Hosting provider, domain and object storage still need owner approval (MASTER_BLUEPRINT OD-01, OD-09).

| Folder | Will contain |
|---|---|
| `backup/` | Encrypted nightly backup of the MySQL database **and** of `storage/app` (photos, originals, verification evidence; skip `private/share-cards`) until object storage with versioning is chosen, plus restore-drill scripts |
| `deploy/` | systemd units (queue worker, scheduler), PHP-FPM pool, deploy runbook |
| `nginx/` | One server block for the app on one origin (ADR-0007): `public/` as web root, `/api/v1` handled by the same app |

The plan is in `../docs/DEPLOYMENT.md`. Files are added once the hosting decision is approved, and each one is tested on staging before use.
