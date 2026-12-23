# Phase 4 monetization: WP-4.1, WP-4.2, WP-4.4

Owner decision 2026-12-23: the §20.4 validation gate is **waived**; build WP-4.1, WP-4.2 and WP-4.4 with the blueprint seed values. WP-4.3 (payment gateway) needs its own approval; WP-4.5 (lead credits) stays deferred.

Specs: MASTER_BLUEPRINT §10, DATABASE_DESIGN §6.9 (draft, followed where it fits), roadmap Phase 4.

## Provisional defaults (owner to confirm)

| ID | Default | Why |
|---|---|---|
| P4-1 | Pro and Premium are seeded with §10.2 values, **not offered** (`is_public = false`) until an admin turns them on | Owner chose the seeds; offering is a separate switch |
| P4-2 | Pro `portfolio.max_photos` is seeded 12, the same as Free since AUD-2 (Free 6 → 12). Admin should raise it in the plan editor | Blueprint seed kept literally; flagged |
| P4-3 | Manual payment only (OD-06 default): the supplier pays by GCash or bank transfer using the **payment instructions an admin enters**, then submits the reference number. No instructions entered → no checkout | No real account numbers are invented |
| P4-4 | A new plan starts when its payment is confirmed; the period is 1 month (or 12 with an annual price). The rest of a previous period is not credited; admins can extend | No proration rule in the blueprint |
| P4-5 | Renewal: the supplier pays again for the same plan; the confirmed payment extends from the current period end | §10.4 |
| P4-6 | Analytics: basic 30 days, standard 30 or 90, advanced 30, 90 or 365 (rollups are kept 13 months) | Makes `analytics.level` a real feature |
| P4-7 | Featured (OD-07): one slot, `search_top`: up to 3 labeled "Featured" suppliers above organic results on the supplier search, category and place pages. Admin schedules placements for Premium (`featured.eligible`) suppliers; no separate price | OD-07 pricing open |
| P4-8 | Service areas over a lower limit stay; only adding is blocked. Photos over the limit become `hidden_by_plan` | §10.4 names photos only |
| P4-9 | Payment proof upload is not built; the reference number is required | Smallest working flow |
| P4-10 | Notices are in-app only (no email until OD-16) | |

## Data (one migration per WP)

- **WP-4.1** data migration: seeds Pro and Premium with limits (only if the codes don't exist). Settings rows `subscription_grace_days` (7) and `payment_instructions` ('').
- **WP-4.2** `supplier_subscriptions`, `subscription_payments`, `payment_transactions` per DATABASE_DESIGN §6.9 without `proof_media_asset_id` (P4-9) and with `purpose` fixed to `subscription`.
- **WP-4.4** `featured_placements` per §6.9 without `subscription_payment_id` (P4-7).

## API contract (`/api/v1`, same envelope rules as the rest)

Supplier (member `view`; changes owner only):
- `GET /supplier/businesses/{s}/billing` → `{ data: { current: Subscription|null, pending_payment: Payment|null, plans: PlanOffer[], payment_instructions: string|null, payments: Payment[] (last 20) } }`
  - `Subscription { id, plan: {code,name}, status, billing_interval, price_amount, current_period_start, current_period_end, grace_ends_at, cancel_at_period_end, granted: bool }`
  - `PlanOffer { code, name, description, price_monthly, price_annual, is_current, limits: { portfolio_photos: int|null, service_areas: int|null, analytics_level, featured_eligible } }` (public active plans plus the default plan)
  - `Payment { id, plan: {code,name}, amount, billing_interval, status, method, payer_reference, created_at, confirmed_at, refunded_amount, reject_reason }`
- `POST /supplier/businesses/{s}/billing/checkout` `{ plan_code, billing_interval: monthly|annual, method: gcash_manual|bank_transfer_manual, payer_reference, idempotency_key }` → `201 { data: Payment }`; same key again → `200` same payment. 409 `PAYMENT_PENDING` if another payment is pending; 422 when payments are not open (no instructions), plan not offered, default plan, or no annual price.
- `POST .../billing/payments/{payment}/withdraw` → `200 { data: Payment }` (pending → void)
- `POST .../billing/cancel` / `POST .../billing/resume` → `200 { data: Subscription }`

Admin:
- `GET /admin/plans` (`plans.manage`) → plans with limits keyed by feature, plus `features` catalogue and `settings { payment_instructions, subscription_grace_days }`
- `PATCH /admin/plans/{code}` `{ name?, description?, price_monthly?, price_annual?, is_public?, is_active?, sort_order?, limits?: {feature_key: value} }`; the default plan cannot be deactivated or hidden and stays ₱0
- `PATCH /admin/billing-settings` `{ payment_instructions?, subscription_grace_days? }` (`payments.manage`)
- `GET /admin/payments?status=pending|confirmed|failed|refunded|all` (`payments.manage`)
- `POST /admin/payments/{payment}/confirm` `{ note? }`, `.../reject` `{ reason }`, `.../refund` `{ amount, reason, idempotency_key }`
- `GET /admin/subscriptions?q=&status=current|all`; `POST /admin/subscriptions/{sub}/extend` `{ days, reason }`; `POST /admin/subscriptions/{sub}/end` `{ reason }`; `POST /admin/subscriptions/grant` `{ supplier (slug), plan_code, days, reason }`
- `GET /admin/featured`, `POST /admin/featured` `{ supplier, category?, location?, starts_at, ends_at, label }`, `POST /admin/featured/{p}/end` (`featured.manage`)

Public: `GET /featured?category=&location=` → `{ data: PublicSupplierCard[] (max 3, each with label) }`.

## Behaviour

- `EntitlementService::planFor` = the plan of the supplier's `active` or `past_due` subscription, else the default plan.
- `subscriptions:advance` (hourly): active past period end → cancelled (if cancel flag or granted) or past_due with grace; past_due past grace → expired. Each change reconciles photo caps and notifies members.
- Photo cap reconcile: photos counting toward the cap, in sort order: the first N are visible, the rest of the visible ones become `hidden_by_plan`; `hidden_by_plan` ones within N come back.
- Confirm/refund write an append-only `payment_transactions` row; confirming twice is a no-op (idempotency key `confirm:{payment}`).
- Everything is audited (`plan.updated`, `billing.settings.updated`, `payment.submitted|confirmed|rejected|refunded|withdrawn`, `subscription.cancel_requested|resumed|extended|ended|granted|expired`, `featured.created|ended`).

## Where a payment gateway plugs in later (WP-4.3, owner: "the structure now, the API in time")

The tables and service already carry what a gateway needs; nothing is built for it yet.

- `subscription_payments.method`: add a `gateway` case to `PaymentMethod`. `payer_reference` holds the gateway's checkout or payment id.
- `payment_transactions.provider` (`manual` today) and `provider_reference`: one row per gateway charge or refund. Add a unique key on `(provider, provider_reference)` and a redacted `provider_payload` JSON column in that work package (DATABASE_DESIGN §6.9).
- Checkout: `SubscriptionService::checkout` already creates the pending payment with an idempotency key; a gateway checkout creates the same row, then redirects to the gateway.
- Confirmation: a verified webhook calls the same logic as `SubscriptionService::confirm` (activation, period, ledger row, photo cap, notice). `confirm` takes an admin today; the gateway version records the provider instead. A second webhook for the same payment is already a no-op.
- Refunds: `SubscriptionService::refund` with the gateway's refund id as the idempotency key.
- Renewal, grace and expiry (`subscriptions:advance`) do not change.
- Still needed then: choice of provider (OD-06), keys in `.env` only (never `VITE_*`), webhook signature check, and the owner's approval for a paid external service.

## Not built

Payment gateway (WP-4.3), lead credits (WP-4.5), proration, invoices/receipts and BIR tax treatment (legal review), terms update (OD-11), email notices (OD-16), payment proof upload.
