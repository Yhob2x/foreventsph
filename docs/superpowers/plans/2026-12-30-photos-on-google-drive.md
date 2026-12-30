# Photos on Google Drive Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move processed supplier photos from local storage to a private Google Drive folder, delete the local copy, and keep showing them at the same address.

**Architecture:** A small `GoogleDrive` HTTP client uploads, downloads and deletes. `DrivePhotos` owns every rule about photos on Drive; the Drive id is stored per variant as `drive_id` in `media_assets.variants`. The variant's `disk` keeps its meaning (`public` = anyone may load it, `local` = private), so existing visibility checks stay valid. A route at the existing `/storage/suppliers/...` address answers when the web server finds no local file.

**Tech Stack:** Laravel 13, PHP 8.3+, Laravel HTTP client, PHPUnit.

**Spec:** `docs/superpowers/specs/2026-12-30-photos-on-google-drive-design.md`

## Global Constraints

- No new Composer package and no migration.
- OAuth scope: `https://www.googleapis.com/auth/drive.file`. Drive files are never shared.
- Photos move only when `photos:to-drive` runs. The app never schedules or dispatches it (owner decision 2026-12-30: Hostinger cron).
- Env names: `GOOGLE_DRIVE_CLIENT_ID`, `GOOGLE_DRIVE_CLIENT_SECRET`, `GOOGLE_DRIVE_REFRESH_TOKEN`, `GOOGLE_DRIVE_CACHE_MB` (default `500`).
- Only collections `portfolio`, `logo` and `cover` move. Verification proofs never do.
- A local file is deleted only after Drive reports the same size and MD5 **and** `drive_id` is committed.
- `drive_id`, tokens and secrets never reach the browser or a log.
- Tests use `Http::fake()` with `Http::preventStrayRequests()`, never the real Drive.
- Before starting: `git status`; stage only the files each task names. Do not push: that needs owner approval.
- Commit messages start with `WP-9.26:` and end with the attribution line of the session.

## Review Focus

1. Drive is down or the token is revoked while an admin hides or removes a photo: the action still works and loses nothing (Task 3).
2. A photo is hidden or deleted while its upload runs: no public copy and no stray Drive file stays behind (Tasks 2 and 3).
3. A photo is hidden while a visitor's request is downloading it: no public temporary copy is written (Task 4).
4. Drive answers 200 with a truncated or different file: the local copy stays (Task 2).
5. A share card, quotation or ranking picture needs a photo that is only on Drive: the photo is drawn (Task 5).

---

### Task 1: Google Drive client

**Files:**
- Create: `app/Support/Media/GoogleDrive.php`
- Modify: `config/services.php`, `.env.example`
- Test: `tests/Feature/GoogleDriveTest.php`

**Interfaces:**
- Produces: `GoogleDrive::upload(string $name, string $bytes): string` (the file id), `download(string $id): ?string` (null on 404), `delete(string $id): void` (404 counts as deleted). Every other failure throws.
- Produces: config `services.google_drive.{client_id,client_secret,refresh_token,cache_mb}`.

- [ ] **Step 1: Add the config and env names.** `cache_mb` is an int. In `.env.example` add the four names with empty secrets and a one-line comment.
- [ ] **Step 2: Write the failing tests**

| Test | Fake | Assert |
|---|---|---|
| `test_upload_returns_the_id_when_size_and_md5_match` | token, folder list with one folder, upload answers `id`, `size`, `md5Checksum` of the bytes | returns the id; request has `uploadType=multipart`, the folder id in `parents`, and the bearer token |
| `test_upload_with_another_md5_deletes_the_drive_file_and_throws` | wrong `md5Checksum` | `RuntimeException`; a DELETE for that id was sent |
| `test_the_folder_is_created_once` | folder list empty, then create | two uploads send one folder create |
| `test_a_rejected_token_is_renewed_once` | first download 401, second 200 | bytes returned; two token requests |
| `test_missing_files` | 404 | `download()` is null; `delete()` does not throw |
| `test_a_drive_error_throws` | 500 | `download()` and `delete()` throw |

- [ ] **Step 3: Run** `php artisan test tests/Feature/GoogleDriveTest.php`. Expected: FAIL, class not found.
- [ ] **Step 4: Implement `final class GoogleDrive`.**
  - Token: POST form to `https://oauth2.googleapis.com/token` with `grant_type=refresh_token`; cache it for 50 minutes. On 401, forget it and retry once.
  - Folder: named `foreventsPh photos ({app.env})`. Look it up with `files.list` (`mimeType='application/vnd.google-apps.folder' and trashed=false`), create it when absent, and cache the id forever, inside `Cache::lock` so two workers do not make two.
  - Upload: `POST https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,size,md5Checksum`, body `multipart/related` (JSON metadata, then `image/webp`).
  - Download: `GET https://www.googleapis.com/drive/v3/files/{id}?alt=media`.
  - Timeouts: connect 5 s, download and delete 15 s, upload 60 s.
- [ ] **Step 5: Run the test again.** Expected: PASS.
- [ ] **Step 6: Commit** `WP-9.26: Google Drive client`.

### Task 2: Move one photo

**Files:**
- Create: `app/Support/Media/DrivePhotos.php`
- Test: `tests/Feature/PhotosOnDriveTest.php` (uses `PublicPortfolioFixtures`, `Storage::fake()` for `public` and `local`)

**Interfaces:**
- Consumes: `GoogleDrive` (Task 1).
- Produces: `DrivePhotos::move(MediaAsset $asset): void`.

- [ ] **Step 1: Write the failing tests**
  - `test_a_moved_photo_has_a_drive_id_and_no_local_file`: every variant has `drive_id`; `disk` and `path` are unchanged; both disks miss the path.
  - `test_a_failed_check_keeps_the_local_file`: wrong MD5; `move()` throws; the file exists; there is no `drive_id`.
  - `test_moving_twice_uploads_once`.
  - `test_verification_proof_never_moves`: an asset in the verification collection; `Http::assertNothingSent()`.
  - `test_a_photo_deleted_during_the_upload_leaves_nothing_on_drive`: soft-delete the asset inside the fake upload callback; assert DELETE for the new id.
  - `test_a_photo_hidden_during_the_upload_stays_private`: in the callback set the variants' `disk` to `local`; after the move `disk` is still `local`, `drive_id` is set, and both disks miss the path.
- [ ] **Step 2: Run** `php artisan test tests/Feature/PhotosOnDriveTest.php`. Expected: FAIL.
- [ ] **Step 3: Implement `DrivePhotos::move()`.** Skip assets that are not ready or not in the three collections. For each variant without `drive_id` whose local file exists:
  1. Upload outside a transaction, with the variant path as the Drive name.
  2. In a transaction, load the asset again with `lockForUpdate()`. If it is gone, or the variant has another path or already a `drive_id`, delete the new Drive file and stop. Otherwise set `drive_id` on the **fresh** variants and save.
  3. After the commit, delete the path from both `public` and `local`.
- [ ] **Step 4: Run** the new test. Expected: PASS.
- [ ] **Step 5: Commit** `WP-9.26: move processed photos to Google Drive`.

### Task 3: Hide, restore and delete photos on Drive

**Files:**
- Create: `app/Jobs/DeleteDriveFiles.php`
- Modify: `app/Services/Suppliers/PortfolioService.php` (`takeOffline`, `bringOnline`, `deleteFilesAfterCommit`), `app/Console/Commands/PurgeOldPersonalData.php` (`eraseSupplier`), `app/Models/MediaAsset.php` (`publicVariants`), `app/Http/Resources/Supplier/PortfolioItemResource.php` (`ownerVariants`)
- Test: `tests/Feature/PhotosOnDriveTest.php`, `tests/Feature/Api/RetentionPurgeTest.php`

**Interfaces:**
- Consumes: `GoogleDrive::delete()`.
- Produces: `DrivePhotos::ids(MediaAsset $asset): list<string>`, `new DeleteDriveFiles(array $ids)`.

- [ ] **Step 1: Write the failing tests**
  - `test_hiding_and_showing_a_drive_photo_needs_no_drive_request`: hide through the API while Drive is faked as 500; it succeeds; `disk` is `local`, `drive_id` is kept, the temporary public copy is gone. Show it again; `disk` is `public`. `Http::assertNothingSent()`.
  - `test_hiding_with_an_old_model_keeps_the_drive_id`: load the asset, set `drive_id` through another instance, call `takeOffline()` with the first one; `drive_id` is still stored.
  - `test_deleting_a_photo_deletes_its_drive_files`: DELETE is sent for every id.
  - `test_the_drive_id_is_not_in_any_response`: the public profile, the owner's portfolio and the admin review do not contain the id.
  - In `RetentionPurgeTest`, `test_a_business_stays_due_when_drive_cannot_delete`: with 500, `purged_at` stays null; with 204, it is set.
- [ ] **Step 2: Run both files.** Expected: the new tests FAIL.
- [ ] **Step 3: Change `takeOffline()` and `bringOnline()`.** Start by reloading the asset with `lockForUpdate()` and copying its attributes onto the passed model: saving old variants would erase a new `drive_id` after the local file is gone. Confirm that every caller runs in a transaction. A variant with `drive_id` changes only `disk`; nothing is copied. The deletes after the commit stay.
- [ ] **Step 4: Change deletion.** `deleteFilesAfterCommit()` also dispatches `DeleteDriveFiles` (`tries = 10`, backoff up to one hour) when there are ids. `eraseSupplier()` deletes Drive files directly, with trashed assets included; on an exception it warns and returns false, like its local deletes.
- [ ] **Step 5: Remove `drive_id`** in `publicVariants()` and `ownerVariants()`.
- [ ] **Step 6: Run** `php artisan test tests/Feature/PhotosOnDriveTest.php tests/Feature/Api/RetentionPurgeTest.php tests/Feature/Api/HiddenPhotoFilesTest.php`. Expected: PASS.
- [ ] **Step 7: Commit** `WP-9.26: hide and delete photos on Google Drive`.

### Task 4: Show the photo

**Files:**
- Create: `app/Http/Controllers/SupplierPhotoController.php`
- Modify: `routes/web.php`, `app/Support/Media/DrivePhotos.php`
- Test: `tests/Feature/PhotosOnDriveTest.php`

**Interfaces:**
- Produces: `DrivePhotos::fetch(MediaAsset $asset, string $variant): ?string`: bytes from Drive. It writes the temporary public copy only when a fresh, locked row still says `disk = public`.
- Produces: `GET /storage/suppliers/{supplier}/{collection}/{asset}/{file}`, with `collection` in portfolio, logo, cover and `file` in thumb.webp, card.webp, large.webp.

Laravel already answers signed links to private files at `/storage/{path}` (route `storage.local`). The new route comes first, so it must answer those links for these photos too.

- [ ] **Step 1: Write the failing tests**
  - `test_a_public_drive_photo_is_shown_and_kept_as_a_temporary_copy`: 200, `image/webp`, `Cache-Control` with `public, max-age=2592000`, no cookie, and the public disk has the file.
  - `test_a_hidden_drive_photo_is_404_without_a_signature_and_shown_with_one`: the signed response is `no-store` and writes no public copy.
  - `test_a_signed_link_to_a_hidden_photo_that_is_not_on_drive_still_works`.
  - `test_a_photo_hidden_during_the_download_leaves_no_public_copy`: hide it inside the fake download callback.
  - `test_an_address_with_another_supplier_or_a_deleted_photo_is_404`.
  - `test_drive_down_gives_503_that_browsers_do_not_keep`: `no-store`.
- [ ] **Step 2: Run the file.** Expected: the new tests FAIL.
- [ ] **Step 3: Implement `fetch()`.** Write the copy under a temporary name, then move it, so nobody receives half a file.
- [ ] **Step 4: Implement the invokable controller.** Find the asset by ULID and require its variant `path` to equal the requested path. A public variant may be shown to anyone; otherwise require `hasValidRelativeSignature()`. Without `drive_id`, serve from the variant's disk or answer 404. Report Drive errors and answer 503.
- [ ] **Step 5: Register the route** with `withoutMiddleware('web')`: a photo needs no session or cookie.
- [ ] **Step 6: Run** the file and `HiddenPhotoFilesTest`. Expected: PASS.
- [ ] **Step 7: Commit** `WP-9.26: show photos from Google Drive`.

### Task 5: Pictures drawn on the server

**Files:**
- Modify: `ContentPhotos.php`, `PromoContentBuilder.php`, `QuotationService.php`, `MonthlyRankingService.php`, `SupplierRankingService.php`, `ShareCardService.php` (all under `app/Services`), `app/Support/Media/DrivePhotos.php`
- Test: `tests/Feature/PhotosOnDriveTest.php`

**Interfaces:**
- Produces: `DrivePhotos::read(?string $path, string $disk = 'public'): ?string`: the local file first, then Drive, finding the asset from the path. A Drive error is reported and gives null, which these callers already treat as a missing photo.

- [ ] **Step 1: Write the failing tests**
  - `test_read_uses_the_local_file_without_asking_drive`.
  - `test_read_gets_a_drive_photo`, and null (no exception) when Drive answers 500.
  - `test_a_share_card_draws_a_photo_that_is_only_on_drive`: the fake download returns a real WebP; assert that a download was sent and the response is 200.
- [ ] **Step 2: Run the file.** Expected: the new tests FAIL.
- [ ] **Step 3: Implement `read()`** and use it for the one supplier-photo `Storage::disk(...)->get(...)` in each of the six services. Leave reads of artwork and cached cards alone.
- [ ] **Step 4: Check for leftovers:** `grep -rnE "disk\((\\$|'public').*->get\(" app`. Expected: only `DrivePhotos`, `PortfolioService` and `ProcessPortfolioImage`.
- [ ] **Step 5: Run** `php artisan test --filter="ShareCard|Ranking|Quotation|Promo|ContentStudio|PhotosOnDrive"`. Expected: PASS.
- [ ] **Step 6: Commit** `WP-9.26: server pictures use photos on Google Drive`.

### Task 6: Commands

**Files:**
- Create: `app/Console/Commands/PhotosToDrive.php`, `app/Console/Commands/PhotosFromDrive.php`
- Test: `tests/Feature/PhotosOnDriveTest.php`

**Interfaces:**
- Produces: `photos:to-drive` (moves, then deletes old temporary copies), `photos:from-drive`. No schedule entry.

- [ ] **Step 1: Write the failing tests**
  - `test_to_drive_moves_every_waiting_photo_and_a_second_run_uploads_nothing`.
  - `test_to_drive_goes_on_after_one_photo_fails_and_reports_failure`: the failed one keeps its local file; the next run moves it.
  - `test_to_drive_without_credentials_fails_and_changes_nothing`.
  - `test_to_drive_does_not_run_twice_at_once`: hold the lock; nothing is sent.
  - `test_from_drive_brings_public_and_hidden_photos_back`: the file is on the variant's disk, `drive_id` is gone and DELETE was sent. When a download fails, that photo keeps its `drive_id` and the command exits with failure.
  - `test_old_temporary_copies_are_deleted`: 8 days old is deleted; within the limit it stays; over the limit the oldest goes; a file **without** `drive_id` stays even at 30 days.
  - `test_nothing_moves_by_itself`: the schedule has no `photos:` command.
- [ ] **Step 2: Run the file.** Expected: the new tests FAIL.
- [ ] **Step 3: Implement the commands** with `chunkById` and one shared `Cache::lock`. `photos:from-drive` downloads first, then in a transaction with the row locked writes the file and removes `drive_id`, and deletes from Drive after the commit.
- [ ] **Step 4: Run the file.** Expected: PASS.
- [ ] **Step 5: Commit** `WP-9.26: photos:to-drive and photos:from-drive`.

### Task 7: Documents and full check

**Files:**
- Create: `docs/adr/ADR-0010-photos-on-google-drive.md`
- Modify: `docs/adr/README.md`, `docs/CHANGELOG.md`, `docs/DEVELOPMENT_ROADMAP.md` (row WP-9.26), `progress/HANDOFF.md`, `docs/DEPLOYMENT.md`, `MASTER_BLUEPRINT.md` §15, `CLAUDE.md` and `AGENTS.md` (the media storage line)

- [ ] **Step 1: Write ADR-0010.** It replaces "local → S3-compatible" of ADR-0002 for supplier photos only. Record approaches, risks, and `photos:from-drive` as the rollback.
- [ ] **Step 2: Update the other documents.** In `docs/DEPLOYMENT.md` change only the env table, the cron line for `photos:to-drive` and the media backup line: the Drive folder needs its own backup. The Nginx `/storage/` block already passes missing files to Laravel.
- [ ] **Step 3: Propose to the owner** one sentence for the privacy page saying that photos are stored with Google. Do not publish wording without approval.
- [ ] **Step 4: Run and report** `php artisan test`, `vendor/bin/pint --test`, `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`, `npm run test:e2e`.
- [ ] **Step 5: Commit** `WP-9.26: record the Google Drive decision`.

### Task 8: Prove it with the real Drive (with the owner)

- [ ] **Step 1:** Check that the three credentials are set, without printing them. Copy `storage/app` and back up the database.
- [ ] **Step 2:** Upload one test photo as a supplier, then run `php artisan photos:to-drive`. This moves every other photo in that database too, so agree on it with the owner first.
- [ ] **Step 3:** Confirm: three files in the private Drive folder, no local copy, and the photo shows in the browser. Hide it: a signed-out visitor gets 404. Delete it: the Drive files are gone.
- [ ] **Step 4:** Compare the number of ready photos with those that have a `drive_id`.
