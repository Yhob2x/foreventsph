# End-to-end tests (Playwright)

Run from the repository root: `npm run build` (skip it while `npm run dev` runs), then `npm run test:e2e`.

- Tests the real Laravel app (ADR-0007). Playwright starts it on http://localhost:8001 with PHP's built-in server and a throwaway SQLite database, `database/e2e.sqlite` (git-ignored). Your MySQL database and the dev server on :8000 are not touched.
- `support/fixtures.php` rebuilds that database on every run: reference seeders plus clearly synthetic users and suppliers. It prints one signed-in session cookie per role (`supplier`, `admin`, one `customer` per browser project). There is no test-only sign-in route.
- Only what lives outside the app is stubbed (`support/browser.ts`): fixture photo files, Messenger (m.me) and Google sign-in.
- Uses the installed Microsoft Edge (`channel: 'msedge'`), at 1440 and 360 px.
- `phase1.pw.ts` covers E2E-01…E2E-08 plus layout checks. E2E-06 deletes a separate `leaver-*` fixture customer per project. Google sign-in and uploads are covered by `php artisan test`.
- Add new flows to the existing spec files (`<flow>.pw.ts`); do not add one script per work package.
