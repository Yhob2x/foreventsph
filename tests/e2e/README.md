# End-to-end tests (Playwright)

Run from the repository root: `npm run build` (skip it while `npm run dev` runs), then `npm run test:e2e`.

- Tests the real Laravel app (ADR-0007). Playwright starts it on http://localhost:8001 with PHP's built-in server and a throwaway SQLite database, `database/e2e.sqlite` (git-ignored). Your MySQL database and the dev server on :8000 are not touched.
- `support/fixtures.php` rebuilds that database on every run: reference seeders plus clearly synthetic users and suppliers. It prints one signed-in session cookie per role (`supplier`, `admin`, one `customer` per browser project). There is no test-only sign-in route.
- One single-process PHP server answers every test, so the default is 2 workers. More workers only wait for each other until tests time out; do not raise it to match the CPU count.
- Speed comes from three settings, not from retries or longer timeouts: SQLite does not wait for the disk (`DB_URL` in `support/env.ts`), the PWA worker is blocked, and `support/global-setup.ts` loads the first page before the tests start.
- `support/serve.mjs` starts the server on PHP 8.4 and 8.5, and stops it if Playwright is killed.
- With `CI=1` a run also writes `playwright-report/` with a trace for each failed test (`npx playwright show-report`). GitHub Actions uploads it when a test fails.
- Only what lives outside the app is stubbed (`support/browser.ts`): fixture photo files, Messenger (m.me) and Google sign-in.
- The phone project visits from its own address (`X-Forwarded-For` in `playwright.config.ts`), because one address may save only 5 inquiries an hour (4 per project now). Splitting a run over several servers hides such limits, so check with a plain `npm run test:e2e` before pushing.
- Uses the installed Microsoft Edge (`channel: 'msedge'`), at 1440 and 360 px.
- `phase1.pw.ts` covers E2E-01…E2E-13 plus layout checks. E2E-13 takes a new supplier (`newcomer-*`, a caterer on desktop and a venue on the phone) from a new account with only 2 photos of work, through the profile picture and cover photo uploads, to a customer inquiry. E2E-06 deletes a separate `leaver-*` fixture customer per project. Google sign-in and uploads are covered by `php artisan test`.
- `collaborators.pw.ts` covers E2E-17 (WP-2.17 event collaborators) with a crediting business per project (`crediter-*`, `collab-{project}`) and Rival Studio as the credited supplier.
- `event-planner.pw.ts` covers E2E-19 (WP-6.1) with a `planner-*`, `helper-*` and `copier-*` customer per project.
- `event-organizer.pw.ts` covers E2E-20 (WP-6.2 to 6.7) and E2E-21 (WP-8.2 full event packages) with an `organizer-*` business and a `client-*` customer per project.
- `open-jobs.pw.ts` covers E2E-22 (WP-8.1, and a question and answer on the offer, WP-8.3) with a verified `jobs-{project}` business (transportation) that matching skips because of its price, and its `applicant-*` member.
- `saved-suppliers.pw.ts` covers E2E-23 (WP-8.4): the `copier-*` customer saves three suppliers and compares two.
- `search.pw.ts` covers E2E-24 (WP-9.8): a misspelled search, suggestions, nothing found on a slow network, and an admin teaching a word.
- `pro-tools.pw.ts` covers E2E-25 (WP-4.8) with a `trial-{project}` business.
- `featured-week.pw.ts` covers E2E-26 (WP-4.9) with a `weeks-{project}` business on Pro that has a week running now, in a category no other test uses.
- `growth.pw.ts` covers E2E-27 (WP-5.2, WP-5.4, WP-5.5): a guide from draft to public and deleted again, a service in a town, the market report and the gate for another town. It opens no town.
- `help-chat.pw.ts` covers E2E-28 (WP-9.15): a visitor asks through Help, an admin answers, the visitor reads it in the same browser.
- `support-tickets.pw.ts` covers E2E-29 (WP-9.18): a customer's ticket with a file, an admin's note and answer, a reply, resolved and opened again. `SUPPORT_SHOTS=<folder>` also saves screenshots.
- `self-service.pw.ts` covers E2E-31 (WP-9.20, WP-9.50): the supplier calendar, the search by event date and pausing. `AVAILABILITY_SHOTS=<folder>` also saves screenshots.
- `content-studio.pw.ts` covers E2E-30 (WP-9.19): an owner agrees to be shown, an admin makes a ranking from recorded views, edits, approves, downloads and records it. `CONTENT_SHOTS=<folder>` also saves screenshots.
- Add new flows to the existing spec files (`<flow>.pw.ts`); do not add one script per work package.
