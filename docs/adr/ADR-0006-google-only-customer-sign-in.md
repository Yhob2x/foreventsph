# ADR-0006 — Customers sign in with Google only

| | |
|---|---|
| Status | **Accepted** (owner, 2026-12-20) |
| Amends | REQ-M15-01 (customer self-registration with email verification and password reset) |
| Extends | ADR-0004 (suppliers sign in with Google only) |

## Context

REQ-M15-01 asks for customer email/password registration, email verification and password reset. All three need a mail provider, and none is chosen yet (OD-16, KI-013). Suppliers already sign in with Google only (ADR-0004). The owner wants the shortest path to a working Phase 2.

## Decision

1. Customers sign up and sign in **only** with Google, through the same endpoint as suppliers: `POST /api/v1/auth/google` with `account_type: "customer"`.
2. The first customer sign-in asks for Terms/Privacy consent, then creates the user with the `customer` role. The email counts as verified because Google verified it. No password is stored.
3. One account may hold both roles (REQ-M15-03). A supplier who signs in as a customer gets the `customer` role added. A customer who signs in as a supplier is asked for a business name and then gets the `supplier` role, a draft business and the owner membership.
4. Admin accounts still cannot sign in through Google.
5. A deleted (deactivated) account cannot sign in again. Its data is anonymized 30 days after the deletion request (REQ-M15-02).

## Consequences

- Customer accounts no longer depend on a mail provider.
- Customers without a Google account cannot create an account. They can still send inquiries as guests (WP-1.10).
- Mail is still needed later for notifications (KI-013).

## Rollback

Add an email/password registration endpoint for customers and re-enable password sign-in for the `customer` role in `SessionController`. Existing Google-linked customer accounts keep working.
