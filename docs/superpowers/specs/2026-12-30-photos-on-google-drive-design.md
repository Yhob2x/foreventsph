# Photos on Google Drive design (WP-9.26)

Owner request 2026-12-30: photos go to local storage first, then move to Google Drive, the local copy is deleted, and the
site shows the photo from Drive. Owner approved approach A on 2026-12-30. Same day, owner decision: **photos move only when a
command runs**; the owner sets its time in the Hostinger cron. Nothing moves by itself after an upload.

## Why

Keep the server disk from filling with photos. This is our reading; the owner has not stated a reason.

## Approaches

| | How a visitor gets the photo | Trade-off |
|---|---|---|
| **A. Through our site (approved)** | The server reads the private Drive file and keeps a small temporary copy | Stable address and real hiding; photo traffic still passes our server |
| B. Direct Google link | The browser loads from Google | No server load, but files must be public and Google may limit or break the links |
| C. S3-compatible storage (ADR-0002 plan) | The browser loads from the bucket | Made for this, but the owner chose Drive |

## How it works

1. Upload and WebP processing stay as they are. The photo shows from the storage link at once.
2. `php artisan photos:to-drive` uploads each WebP version (thumb, card, large) of every photo not moved yet to a private Drive
   folder that the app creates. The app's own schedule does not run it: the owner calls it, or a Hostinger cron job does.
3. The command compares the size and MD5 that Drive reports with the local file. Only when both match does it save the Drive file
   id and delete the local copy. After a failure the local copy stays and the next run tries again.
4. The photo address does not change: `/storage/suppliers/...`. When no local file is there, Laravel gets it from Drive and
   writes it back to the public folder as a temporary copy, so the web server answers the next visitors.
5. At the end of each run the same command deletes temporary copies older than 7 days, then the oldest ones until they fit in 500 MB
   (`GOOGLE_DRIVE_CACHE_MB`). It never deletes a file that is not on Drive.
6. Hiding, removing or suspending works without a download: the photo is marked private, its temporary copy is deleted, and the
   public address answers 404. The owner still sees their own hidden photo through the short-lived signed address.
7. Deleting a photo deletes the Drive file too, through a queue job with retries. The retention purge deletes Drive files
   before it marks a business as erased.

## Rules

- **Only portfolio photos, logos and covers move.** Verification proofs, event plan documents, support files, share cards and
  Promo Studio artwork never go to Drive.
- Google access uses the `drive.file` scope: the app sees only files it made. Drive files are never shared.
- Secrets live only in `.env`. They are never logged, committed or sent to the browser. Drive file ids are not sent either.
- There is no on/off setting: without the command nothing moves. Two runs never work at the same time.
- `photos:from-drive` brings everything back. Remove the cron job first, or the next run moves them again.
- No new Composer package: Laravel's HTTP client is enough. No migration: the Drive id is stored in `media_assets.variants`.

## Not included

An admin screen, suppliers' own Drive accounts, moving private documents, and keeping the original upload (it is still deleted
after processing, owner decision 2026-12-20).

## Risks the owner accepts

- **After a move, Drive holds the only lasting copy.** A closed Google account, a revoked token or files deleted in Drive mean
  lost photos. Backups must include the Drive folder.
- The first view of a photo that has no temporary copy is slower, and it fails while Drive is down.
- Drive is not made to host website images. If traffic grows, S3-compatible storage is the replacement; `photos:from-drive`
  is the way out.
