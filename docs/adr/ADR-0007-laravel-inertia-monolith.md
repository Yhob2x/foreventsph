# ADR-0007 — One Laravel application with React through Inertia

| | |
|---|---|
| Status | **Accepted** (owner, 2026-12-22) |
| Supersedes | ADR-0002 §2 (two independent applications: React/Vite SPA + Laravel REST API) |
| Keeps | ADR-0003 (one public repository), ADR-0004/0006 (Google-only supplier and customer sign-in), ADR-0005 (Behance-style UX) |

## Context

Until 2026-12-22 foreventsPh was two applications in one repository: `foreventsph-frontend` (React + Vite SPA with React Router, prerendered public pages) and `foreventsph-api` (Laravel REST API under `/api/v1` with Sanctum cookie auth). The owner asked to turn it into one traditional Laravel application using the official Laravel React starter kit with Inertia, without losing any finished work.

## Decision

1. **One Laravel application at the repository root**, with the standard Laravel directory structure. React lives in `resources/js` and is served through **Inertia**. One MySQL database.
2. **Starter kit:** the wiring of the official `laravel/react-starter-kit` (Inertia, Fortify, `HandleInertiaRequests`, `app.blade.php`, Vite with `laravel-vite-plugin`). Kit features the product does not use (registration, dashboard, settings, passkeys, appearance) are not installed.
3. **Authentication: Laravel Fortify** for admin password sign-in, password reset and two-factor sign-in. Registration stays off: suppliers and customers sign in with Google only (ADR-0004, ADR-0006) through the existing custom controller, which logs in with the same web session.
4. **Hybrid data loading:** pages get their first data as Inertia props from controllers. In-page actions (uploads with progress, endless scroll, Appreciate/Save, inquiry hand-off) keep calling the same-origin JSON endpoints under `/api/v1` with the same session. These endpoints are part of this one application; they are not a separate service.
5. **No Inertia SSR** for now. Public pages get their title, description, Open Graph and canonical tags from the server-rendered root template, which replaces the prerender script and the separate share-preview page.
6. No microservices, no modular-monolith packages, no separately deployed frontend.

## Consequences

- One deploy: PHP app plus `npm run build` at build time. Node is not needed at runtime.
- No CORS or cross-origin Sanctum setup; `FRONTEND_URL` and `VITE_API_*` go away.
- Admin two-factor secrets must be set up again, because Fortify stores them in a different encrypted format.
- The Google sign-in authorized JavaScript origin changes to the Laravel app's URL (owner changes it in Google Cloud console).
- Page body text of public pages needs JavaScript (no SSR); meta tags do not.
- Playwright E2E tests run against the real app with a test database instead of a mocked API.

## Rollback

The last two-app state is commit `b2b1a1a` on `main`. The migration is done on branch `monolith-inertia`; `main` keeps the two-app layout until the owner merges.
