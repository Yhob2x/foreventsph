# ADR-0004 — Suppliers sign in with Google only

| | |
|---|---|
| Status | **Accepted** (owner, 2026-12-20) |
| Amends | WP-1.2 supplier accounts (email/password registration removed for suppliers) |

## Context

Supplier sign-up used email and password, so it needed real email delivery for verification and password reset. No mail provider is chosen yet (OD-16, KI-013), and that blocked the MVP. The owner wants the shortest path to a working Phase 1.

## Decision

1. Suppliers sign up and sign in **only** with Google, through Google Identity Services in the SPA. The SPA sends the Google ID token to `POST /api/v1/auth/google`. The API checks it (audience = our client id, Google issuer, `email_verified`, not expired) and starts the normal Sanctum session.
2. The first sign-in asks for the business name and Terms/Privacy consent, then creates the user, the draft supplier and the owner membership in one transaction, as before. The email counts as verified because Google verified it. No password is stored.
3. `POST /auth/register` is removed. Password sign-in rejects supplier accounts.
4. Admins keep email/password sign-in (`app:create-admin`). An admin account cannot sign in through Google.
5. An existing supplier account with the same email is linked to the Google account on first Google sign-in. A Google account cannot take over an email that is already linked to a different Google account.
6. The token is checked through Google's tokeninfo endpoint (no new package, no client secret). Only the public client id is configured: `GOOGLE_CLIENT_ID` (API) and `VITE_GOOGLE_CLIENT_ID` (SPA).

## Consequences

- Supplier sign-up no longer depends on a mail provider. Mail is still needed later for admin password reset and inquiry notifications (KI-013).
- Suppliers without a Google account cannot join. Accepted for the Kabankalan MVP.
- The owner must create a Google OAuth client (Web) and add each SPA origin as an authorized JavaScript origin.
- Each sign-in makes one HTTPS call to Google. If volume grows, verify the JWT locally against Google's public keys.
- Google sends name and email only; the profile picture is not stored.

## Rollback

Restore `RegisterController`, `RegisterSupplierRequest`, the `/auth/register` route and the register page from git history (before this ADR's commit), and remove the supplier check in `SessionController`. `users.google_id` can stay; `users.password` stays nullable.
