# ADR-0010 — Supplier photos on Google Drive, moved by a command

| | |
|---|---|
| Status | **Accepted** (owner, 2026-12-30) |
| Amends | ADR-0002: "local → S3-compatible" no longer applies to supplier photos. Other files stay on the server |
| Design | `docs/superpowers/specs/2026-12-30-photos-on-google-drive-design.md` |

## Context

Processed supplier photos stay on the server disk. The owner wants them in local storage first, then on Google Drive, with the local copy deleted and the site showing the Drive photo.

## Decision

1. **`php artisan photos:to-drive` moves the photos.** Nothing moves by itself: the owner runs it or sets its time as a Hostinger cron job. The app's own schedule does not include it.
2. **Only portfolio photos, logos and covers.** Verification proofs, event plan documents and support files never leave the server.
3. A local file is deleted only after Drive reports the same size and MD5 and the Drive id is saved.
4. **Visitors load photos from our address, never from Google.** The Drive folder is private. Laravel gets a missing photo from Drive and keeps a temporary copy for at most about 7 days and `GOOGLE_DRIVE_CACHE_MB` (500 MB), cleaned at the end of each run.
5. Hiding, removing and suspending work as before and need no answer from Drive.
6. Access uses OAuth with the `drive.file` scope, so the app sees only files it made. A service account has no storage of its own.

Rejected: direct Google links, because files must be public and Google may limit them. S3-compatible storage is made for this and stays the replacement when traffic grows.

## Consequences

- **Drive holds the only lasting copy.** A closed account or files deleted there mean lost photos, so the folder needs its own backup.
- The first view of a photo without a temporary copy is slower, and fails while Drive is down.
- Temporary copies are only cleaned when the command runs.
- Supplier photos are stored with Google. The privacy page must say so before launch (OD-11).

## Rollback

Remove the cron job, run `php artisan photos:from-drive` until it reports 0 failed, then revert the merge. Reverting first makes the photos on Drive unreachable.
