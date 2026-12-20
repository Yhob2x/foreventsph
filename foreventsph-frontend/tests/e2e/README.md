# End-to-end tests (Playwright)

Run from `foreventsph-frontend/`: `npm run test:e2e` (reuses a running `npm run dev`, otherwise starts it).

- Uses the installed Microsoft Edge (`channel: 'msedge'`), at 1440 and 360 px.
- The API is mocked in the browser (`support/mock-api.ts`, synthetic data only). Nothing reaches Laravel or the database.
- `phase1.pw.ts` covers E2E-01…E2E-05 at the UI level plus layout checks. Server-side steps are covered by `php artisan test`.
- Add new flows to the existing spec files (`<flow>.pw.ts`); do not add one script per work package.
