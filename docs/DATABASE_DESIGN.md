# foreventsPh — Database Schema & ERD

| | |
|---|---|
| Document | `DATABASE_DESIGN.md` |
| Version | 0.1.0 (draft) |
| Date | 2026-12-19 |
| Status | **Phase 1 implemented; Phases 2–5 remain proposed** |
| Governed by | `MASTER_BLUEPRINT.md` v2.0.2 (§3, §4.4, §7–§11, §14, §15, §18, §21) |
| Database | MySQL 8 (InnoDB, `utf8mb4_unicode_ci`) |

> **Reading rule.** Tags follow the blueprint: **[C]** confirmed by the owner, **[R]** recommended by the development team (binding once the owner approves), **[TBD]** open decision (cross-referenced to blueprint §21 `OD-xx`, or listed in §12 of this document).

---

## 1. Status (read first)

> **Draft beyond Phase 1 (2026-12-19).** Only the tables that exist in `foreventsph-api/database/migrations/` are authoritative. Every Phase 2–5 section below is a draft and is **not maintained** until that phase's work package is approved; the migration, not this file, is then the source of truth. Unused Phase 1 tables (`content_reports`, `platform_settings`, `user_profiles`, `users.two_factor_*`) are frozen — see CLAUDE.md rule 8.

- **Framework base tables** come from the four migration files below; Phase 1 tables are implemented as listed in the migration history and §11.1. These base migrations are in `foreventsph-api/database/migrations/`:

  | Migration file | Tables |
  |---|---|
  | `0001_01_01_000000_create_users_table.php` | `users`, `password_reset_tokens`, `sessions` |
  | `0001_01_01_000001_create_cache_table.php` | `cache`, `cache_locks` |
  | `0001_01_01_000002_create_jobs_table.php` | `jobs`, `job_batches`, `failed_jobs` |
  | `2026_12_19_044817_create_personal_access_tokens_table.php` | `personal_access_tokens` (Laravel Sanctum) |

- **Phase 1 base tables were implemented (WP-1.1, 2026-12-19)** as migrations `2026_12_19_100001` … `100029` in the order of §11.1, verified on SQLite and XAMPP MariaDB. WP-1.7 adds migration `2026_12_19_150000` to add a public ULID to verification evidence; SQLite migration/rollback is tested, and it has been applied to XAMPP MariaDB (all 30 migrations Ran). The MySQL-only parts (CHECK constraints, generated `default_lock`, FULLTEXT) still need a run on Oracle MySQL 8 if that becomes the deployment target (KI-001). Tables for Phases 2–5 remain a proposed design.
- **Migrations are written per phase** (blueprint §18), and only inside an approved work package. A table's "Phase" says when its migration is first written. No phase's tables are created ahead of time. The one deliberate split is the plan **catalogue** (`subscription_plans`, `subscription_features`, `subscription_limits`): per blueprint v2.0.2 it is created in Phase 1 with only the Free plan seeded, while subscriptions, payments and paid plans stay in Phase 4 (§11.2).
- Column lists are complete enough to write migrations from, but they will be reviewed again in each phase's implementation plan. Any change to this document follows blueprint §22: update this document, add an ADR when the decision is architectural, and add a changelog entry.
- **Market scope [C] (owner decision, 2026-12-19):** Kabankalan City first, then Negros-wide (Negros Occidental and Negros Oriental) only. There is no planned expansion beyond Negros. The `locations` schema stays generic (region / province / city-municipality), but **seed data covers Negros Island provinces only** (§9).

---

## 2. Conventions [R] (blueprint §11.1)

| Topic | Rule |
|---|---|
| Engine and charset | MySQL 8 InnoDB, `utf8mb4`, collation `utf8mb4_unicode_ci` (already the `mysql` connection default in `config/database.php`). Minimum server version **8.0.16** so `CHECK` constraints are enforced. [R] MySQL 8.4 LTS for new installs. |
| Primary keys | `id BIGINT UNSIGNED AUTO_INCREMENT` (`$table->id()`). Exceptions: Laravel framework tables with string keys (`sessions`, `cache`, `password_reset_tokens`, `job_batches`) and `notifications` (UUID). |
| Public identifiers | `ulid CHAR(26) NOT NULL UNIQUE` (`$table->ulid('ulid')->unique()`, model `HasUlids` with `uniqueIds(): ['ulid']`) on **every** entity exposed in URLs or API payloads (blueprint v2.0.2 §11.1: users, suppliers, verification requests and evidence, portfolio albums and items, media, services, packages, inquiries, messages, event requests, lead distributions, proposals, subscriptions, payments, reports, reviews). **Sequential `id` values are never serialized** by API Resources. Public supplier pages use `slug`. Taxonomy rows (categories, event types, locations) are exposed by `slug`, and plans by `code`. `notifications` keeps Laravel's standard non-sequential UUID primary key as its public identifier (§6.11). |
| Timestamps | Laravel `timestamps()` (`created_at`, `updated_at` as `TIMESTAMP NULL`), always stored in **UTC** (`APP_TIMEZONE=UTC`). The UI converts to `Asia/Manila`. Calendar facts (event date, availability date, proposal validity) use `DATE`, with no timezone. Note: `TIMESTAMP` ends in 2038, which is acceptable for the operational horizon here. |
| Money | `DECIMAL(12,2)`. Currency is implicitly **PHP**, so there is no currency column. Floats are never used. Lead *credits* are integer units (`INT`), not money. |
| Enumerations | `VARCHAR(32)` backed by a PHP string-backed enum (`app/Enums`). Valid values are validated in Form Requests and cast on the model. No MySQL `ENUM` type. |
| Booleans | `TINYINT(1)` (`$table->boolean()`), with an explicit default. |
| Foreign keys | Always declared (`foreignId()->constrained()`), and `ON DELETE` is chosen deliberately for each relation: **RESTRICT by default**, **CASCADE only for pure child rows** (pivots, line items, logs owned by a parent), and **SET NULL** for optional references that must not block deletion. Documented exceptions are Laravel/Sanctum/Spatie **polymorphic** columns and the `audit_logs` target, which must outlive their targets. |
| Soft deletes | `deleted_at TIMESTAMP NULL` on user-generated business entities: suppliers, services, packages, portfolio albums and items, media assets, event requests, inquiries, messages, proposals, reviews and review responses, plus users (account-deletion grace period). **Hard deletes** for pivots, reference data (deactivated with `is_active` instead) and logs. Because suppliers and similar parents are soft-deleted, a cascade on a child only fires when a retention or purge job hard-deletes the parent. |
| JSON columns | Only for display-only lists, audit snapshots, gateway payloads and settings blobs that are never filtered or joined on. Each JSON column states its justification. |
| Hashing of identifiers | IP addresses and similar identifiers in analytics and audit tables are stored as `CHAR(64)` **HMAC-SHA256** values (keyed with a dedicated secret, not `APP_KEY`) [R]. Raw IP addresses live only in `sessions` (short-lived) and in web server logs (≤ 30 days, §14.2). |
| Naming | snake_case plural table names. Pivots use the explicit names below, not Laravel's alphabetical default. Foreign key columns are `<entity>_id`, and user references describe their role (`reviewed_by_user_id`). |
| Driver-specific DDL | Tests run on SQLite in memory (blueprint §17). `FULLTEXT` indexes, generated columns used for partial uniqueness, and `CHECK` constraints are added in MySQL-only branches (`if (DB::getDriverName() === 'mysql')`), and the optional MySQL CI job covers them. |
| Standard columns | Unless stated otherwise, each table has `id`, `created_at` and `updated_at`. To save space, field tables below show these as one row. |

---

## 3. Mapping the master-prompt table names to this schema [R]

The owner's master prompt lists table names. This schema keeps them except in the following cases:

| Prompt name | Schema decision | Reason |
|---|---|---|
| `roles`, `permissions` | Kept, using the **spatie/laravel-permission** table shape: `roles`, `permissions`, `model_has_roles`, `model_has_permissions`, `role_has_permissions` [R] [TBD dependency approval] | See §6.2. A custom fallback is documented there. |
| `supplier_locations` | Implemented as **`supplier_service_areas`** (`supplier_id`, `location_id`). The supplier's *base* location is `suppliers.base_location_id`. | FR-03 separates the base location from the served locations. §7.3 and the `service_areas.max` feature use the term "service area". |
| `event_locations` | Replaced by **one shared curated `locations` table** (region → province → city/municipality → barangay, PSGC-coded). It is referenced by suppliers (base location), service areas, event requests, inquiries and portfolio albums. Per-request venue detail is a free-text `venue_note` on `event_requests`. | A single hierarchy lets the "covers the whole province" lookup (§7.3), location pages (M04), matching (§8.3) and admin taxonomy management (M13) all use the same IDs. A per-request location table would duplicate place names and break matching. |
| `favorites` | Kept as `favorites` (customer → supplier only). | Only suppliers can be saved (M16). If other targets are ever needed, a migration renames or extends it. |
| `review_reports` | **Folded into `content_reports`** (`target_type = supplier_review`) [R]. A short section documents the standalone shape in case the owner prefers a separate table. | One moderation queue for every reportable object. See §6.10. |
| `payment_transactions` vs `subscription_payments` | Both are kept. `subscription_payments` is the business record (what was owed or paid, for which period). `payment_transactions` is the money-movement ledger (charge, refund, adjustment; manual or gateway). | Refunds and gateway retries need a ledger separate from the invoice-like record. |

**Supporting tables added [R]** (each is justified in its section): `locations`, `supplier_service_areas`, `supplier_event_types`, `supplier_slug_redirects`, `supplier_verification_evidence`, `supplier_availability_dates`, `consent_texts`, `supplier_stats_daily`, `featured_placements`, plus the Spatie pivot tables.

---

## 4. Entity-relationship diagrams

The ERDs show keys and the columns that matter for relationships. Full column lists are in §6. `PK` is the primary key, `FK` a foreign key and `UK` a unique key. Where a column is both a foreign key and part of a unique key, the diagram shows `FK`.

### 4.1 Overview (main entities only)

```mermaid
erDiagram
    users ||--o{ supplier_users : "member of"
    suppliers ||--|{ supplier_users : "has members"
    locations ||--o{ suppliers : "base location"
    suppliers ||--o{ supplier_service_areas : "serves"
    locations ||--o{ supplier_service_areas : "covered by"
    suppliers ||--o{ supplier_category_assignments : "offers"
    supplier_categories ||--o{ supplier_category_assignments : "assigned"
    suppliers ||--o{ supplier_packages : "publishes"
    suppliers ||--o{ portfolio_items : "showcases"
    media_assets ||--o| portfolio_items : "rendered by"
    suppliers ||--o{ supplier_verifications : "verified by"
    suppliers ||--o{ supplier_inquiries : "receives"
    users ||--o{ event_requests : "submits"
    event_requests ||--|{ event_request_services : "requests"
    event_requests ||--o{ lead_distributions : "distributed as"
    suppliers ||--o{ lead_distributions : "receives"
    lead_distributions ||--o{ supplier_proposals : "answered by"
    supplier_inquiries ||--o{ supplier_proposals : "answered by"
    subscription_plans ||--o{ supplier_subscriptions : "plan of"
    suppliers ||--o{ supplier_subscriptions : "subscribes"
    suppliers ||--o{ supplier_reviews : "reviewed in"
```

### 4.2 Accounts

```mermaid
erDiagram
    users {
        bigint id PK
        char ulid UK
        varchar email UK
        varchar status
        timestamp deleted_at
    }
    user_profiles {
        bigint id PK
        bigint user_id FK
        varchar mobile_number
        bigint avatar_media_asset_id FK
    }
    roles {
        bigint id PK
        varchar name
        varchar guard_name
    }
    permissions {
        bigint id PK
        varchar name
        varchar guard_name
    }
    model_has_roles {
        bigint role_id FK
        varchar model_type
        bigint model_id
    }
    model_has_permissions {
        bigint permission_id FK
        varchar model_type
        bigint model_id
    }
    role_has_permissions {
        bigint permission_id FK
        bigint role_id FK
    }
    sessions {
        varchar id PK
        bigint user_id
        int last_activity
    }
    personal_access_tokens {
        bigint id PK
        varchar tokenable_type
        bigint tokenable_id
        varchar token UK
    }
    users ||--o| user_profiles : "has"
    roles ||--o{ model_has_roles : "granted"
    users ||--o{ model_has_roles : "holds via morph"
    permissions ||--o{ model_has_permissions : "granted"
    permissions ||--o{ role_has_permissions : "in"
    roles ||--o{ role_has_permissions : "has"
    users ||--o{ sessions : "logged in"
    users ||--o{ personal_access_tokens : "owns via morph"
```

### 4.3 Suppliers, taxonomy and portfolio

```mermaid
erDiagram
    suppliers {
        bigint id PK
        char ulid UK
        varchar slug UK
        varchar name
        varchar status
        varchar verification_status
        bigint base_location_id FK
        bigint logo_media_asset_id FK
        timestamp deleted_at
    }
    supplier_slug_redirects {
        bigint id PK
        varchar old_slug UK
        bigint supplier_id FK
    }
    supplier_users {
        bigint id PK
        bigint supplier_id FK
        bigint user_id FK
        varchar role
    }
    supplier_categories {
        bigint id PK
        varchar slug UK
        varchar name
        boolean is_active
    }
    supplier_category_assignments {
        bigint id PK
        bigint supplier_id FK
        bigint supplier_category_id FK
        boolean is_primary
    }
    event_types {
        bigint id PK
        varchar slug UK
        varchar name
    }
    supplier_event_types {
        bigint id PK
        bigint supplier_id FK
        bigint event_type_id FK
    }
    locations {
        bigint id PK
        bigint parent_id FK
        bigint province_id FK
        varchar psgc_code UK
        varchar type
        varchar slug UK
    }
    supplier_service_areas {
        bigint id PK
        bigint supplier_id FK
        bigint location_id FK
    }
    supplier_services {
        bigint id PK
        char ulid UK
        bigint supplier_id FK
        bigint supplier_category_id FK
        varchar name
        decimal price_from
    }
    supplier_packages {
        bigint id PK
        char ulid UK
        bigint supplier_id FK
        bigint supplier_category_id FK
        decimal price_from
        decimal price_to
    }
    supplier_verifications {
        bigint id PK
        char ulid UK
        bigint supplier_id FK
        varchar status
        bigint reviewed_by_user_id FK
    }
    supplier_verification_evidence {
        bigint id PK
        char ulid UK
        bigint supplier_verification_id FK
        varchar evidence_type
        bigint media_asset_id FK
    }
    supplier_availability_dates {
        bigint id PK
        bigint supplier_id FK
        date unavailable_on
    }
    media_assets {
        bigint id PK
        char ulid UK
        bigint supplier_id FK
        bigint uploaded_by_user_id FK
        varchar collection
        varchar path
        varchar processing_status
    }
    portfolio_albums {
        bigint id PK
        char ulid UK
        bigint supplier_id FK
        bigint cover_portfolio_item_id FK
        bigint event_type_id FK
    }
    portfolio_items {
        bigint id PK
        char ulid UK
        bigint supplier_id FK
        bigint portfolio_album_id FK
        bigint media_asset_id FK
        varchar visibility
        int sort_order
    }
    suppliers ||--o{ supplier_slug_redirects : "redirected from"
    suppliers ||--|{ supplier_users : "members"
    suppliers ||--o{ supplier_category_assignments : "categories"
    supplier_categories ||--o{ supplier_category_assignments : "suppliers"
    suppliers ||--o{ supplier_event_types : "event types"
    event_types ||--o{ supplier_event_types : "suppliers"
    locations ||--o{ locations : "parent of"
    locations ||--o{ suppliers : "base of"
    suppliers ||--o{ supplier_service_areas : "serves"
    locations ||--o{ supplier_service_areas : "served"
    suppliers ||--o{ supplier_services : "offers"
    supplier_categories ||--o{ supplier_services : "classifies"
    suppliers ||--o{ supplier_packages : "sells"
    supplier_categories ||--o{ supplier_packages : "classifies"
    suppliers ||--o{ supplier_verifications : "history"
    supplier_verifications ||--o{ supplier_verification_evidence : "evidence"
    suppliers ||--o{ supplier_availability_dates : "blocks"
    suppliers ||--o{ media_assets : "stores"
    suppliers ||--o{ portfolio_albums : "groups"
    suppliers ||--o{ portfolio_items : "shows"
    portfolio_albums ||--o{ portfolio_items : "contains"
    media_assets ||--o| portfolio_items : "image of"
```

### 4.4 Customers and events

```mermaid
erDiagram
    users {
        bigint id PK
        char ulid UK
    }
    customer_profiles {
        bigint id PK
        bigint user_id FK
        bigint default_location_id FK
    }
    favorites {
        bigint id PK
        bigint user_id FK
        bigint supplier_id FK
    }
    suppliers {
        bigint id PK
    }
    event_types {
        bigint id PK
        varchar slug UK
    }
    locations {
        bigint id PK
        varchar slug UK
    }
    consent_texts {
        bigint id PK
        varchar consent_key
        varchar version
    }
    event_requests {
        bigint id PK
        char ulid UK
        bigint customer_user_id FK
        bigint event_type_id FK
        bigint location_id FK
        date event_date
        decimal budget_total
        varchar status
        bigint consent_text_id FK
    }
    event_request_services {
        bigint id PK
        bigint event_request_id FK
        bigint supplier_category_id FK
        decimal budget_allocated
    }
    supplier_categories {
        bigint id PK
    }
    users ||--o| customer_profiles : "has"
    locations ||--o{ customer_profiles : "default for"
    users ||--o{ favorites : "saves"
    suppliers ||--o{ favorites : "saved in"
    users ||--o{ event_requests : "submits"
    event_types ||--o{ event_requests : "type of"
    locations ||--o{ event_requests : "held at"
    consent_texts ||--o{ event_requests : "consented with"
    event_requests ||--|{ event_request_services : "needs"
    supplier_categories ||--o{ event_request_services : "category"
```

### 4.5 Leads, inquiries and proposals

```mermaid
erDiagram
    event_requests {
        bigint id PK
        char ulid UK
    }
    event_request_services {
        bigint id PK
        bigint event_request_id FK
    }
    suppliers {
        bigint id PK
    }
    lead_matches {
        bigint id PK
        bigint event_request_service_id FK
        bigint supplier_id FK
        bigint lead_distribution_id FK
        decimal score
        varchar exclusion_reason
    }
    lead_distributions {
        bigint id PK
        char ulid UK
        bigint event_request_id FK
        bigint supplier_id FK
        varchar status
        timestamp contact_shared_at
    }
    supplier_inquiries {
        bigint id PK
        char ulid UK
        bigint supplier_id FK
        bigint customer_user_id FK
        bigint location_id FK
        bigint consent_text_id FK
        varchar status
        varchar outcome
    }
    inquiry_messages {
        bigint id PK
        char ulid UK
        bigint supplier_inquiry_id FK
        bigint sender_user_id FK
        varchar sender_role
    }
    supplier_proposals {
        bigint id PK
        char ulid UK
        bigint supplier_id FK
        bigint lead_distribution_id FK
        bigint supplier_inquiry_id FK
        bigint event_request_id FK
        decimal total_amount
        varchar status
    }
    proposal_items {
        bigint id PK
        char ulid UK
        bigint supplier_proposal_id FK
        bigint supplier_category_id FK
        decimal quantity
        decimal unit_price
    }
    event_request_services ||--o{ lead_matches : "candidates"
    suppliers ||--o{ lead_matches : "considered"
    event_requests ||--o{ lead_distributions : "sent as"
    suppliers ||--o{ lead_distributions : "receives"
    lead_distributions ||--o{ lead_matches : "selected from"
    suppliers ||--o{ supplier_inquiries : "receives"
    supplier_inquiries ||--o{ inquiry_messages : "thread"
    lead_distributions ||--o{ supplier_proposals : "answered by"
    supplier_inquiries ||--o{ supplier_proposals : "answered by"
    event_requests ||--o{ supplier_proposals : "compared under"
    supplier_proposals ||--|{ proposal_items : "lines"
```

### 4.6 Subscriptions, payments and lead credits

```mermaid
erDiagram
    subscription_plans {
        bigint id PK
        varchar code UK
        decimal price_monthly
        boolean is_default
    }
    subscription_features {
        bigint id PK
        varchar feature_key UK
        varchar value_type
    }
    subscription_limits {
        bigint id PK
        bigint subscription_plan_id FK
        bigint subscription_feature_id FK
        varchar value
    }
    suppliers {
        bigint id PK
    }
    supplier_subscriptions {
        bigint id PK
        char ulid UK
        bigint supplier_id FK
        bigint subscription_plan_id FK
        varchar status
        timestamp current_period_end
    }
    subscription_payments {
        bigint id PK
        char ulid UK
        bigint supplier_subscription_id FK
        bigint supplier_id FK
        decimal amount
        varchar status
    }
    payment_transactions {
        bigint id PK
        char ulid UK
        bigint subscription_payment_id FK
        varchar transaction_type
        decimal amount
        varchar idempotency_key UK
    }
    featured_placements {
        bigint id PK
        bigint supplier_id FK
        bigint subscription_payment_id FK
        varchar slot
    }
    lead_credit_wallets {
        bigint id PK
        bigint supplier_id FK
        int balance
    }
    lead_credit_transactions {
        bigint id PK
        char ulid UK
        bigint lead_credit_wallet_id FK
        bigint supplier_id FK
        bigint lead_distribution_id FK
        varchar transaction_type
        int credits
        varchar idempotency_key UK
    }
    lead_distributions {
        bigint id PK
    }
    subscription_plans ||--o{ subscription_limits : "limits"
    subscription_features ||--o{ subscription_limits : "valued in"
    subscription_plans ||--o{ supplier_subscriptions : "plan of"
    suppliers ||--o{ supplier_subscriptions : "subscribes"
    supplier_subscriptions ||--o{ subscription_payments : "billed by"
    subscription_payments ||--o{ payment_transactions : "ledger"
    suppliers ||--o{ featured_placements : "featured"
    subscription_payments ||--o{ featured_placements : "pays for"
    suppliers ||--o| lead_credit_wallets : "wallet"
    lead_credit_wallets ||--o{ lead_credit_transactions : "entries"
    lead_distributions ||--o{ lead_credit_transactions : "charged for"
```

### 4.7 Trust, analytics and administration

```mermaid
erDiagram
    suppliers {
        bigint id PK
    }
    users {
        bigint id PK
    }
    supplier_reviews {
        bigint id PK
        char ulid UK
        bigint supplier_id FK
        bigint reviewer_user_id FK
        bigint supplier_proposal_id FK
        tinyint rating
        varchar status
    }
    review_responses {
        bigint id PK
        char ulid UK
        bigint supplier_review_id FK
        bigint responder_user_id FK
    }
    content_reports {
        bigint id PK
        char ulid UK
        varchar target_type
        bigint supplier_id FK
        bigint portfolio_item_id FK
        bigint inquiry_message_id FK
        bigint supplier_review_id FK
        bigint reporter_user_id FK
        varchar status
    }
    supplier_impressions {
        bigint id PK
        bigint supplier_id FK
        varchar impression_type
        char session_hash
        timestamp occurred_at
    }
    supplier_contact_clicks {
        bigint id PK
        bigint supplier_id FK
        varchar channel
        timestamp occurred_at
    }
    supplier_stats_daily {
        bigint id PK
        bigint supplier_id FK
        date stat_date
        int profile_views
    }
    notifications {
        char id PK
        varchar notifiable_type
        bigint notifiable_id
        timestamp read_at
    }
    audit_logs {
        bigint id PK
        bigint actor_user_id FK
        varchar action
        varchar auditable_type
        bigint auditable_id
    }
    platform_settings {
        bigint id PK
        varchar setting_key UK
        bigint updated_by_user_id FK
    }
    suppliers ||--o{ supplier_reviews : "reviewed"
    users ||--o{ supplier_reviews : "writes"
    supplier_reviews ||--o| review_responses : "answered"
    suppliers ||--o{ content_reports : "reported"
    supplier_reviews ||--o{ content_reports : "reported"
    users ||--o{ content_reports : "files"
    suppliers ||--o{ supplier_impressions : "seen"
    suppliers ||--o{ supplier_contact_clicks : "contacted"
    suppliers ||--o{ supplier_stats_daily : "rolled up"
    users ||--o{ notifications : "notified via morph"
    users ||--o{ audit_logs : "acts"
    users ||--o{ platform_settings : "last edited"
```

---

### 4.8 Event planner (WP-6.1, implemented)

Private side on the left of `event_plan_templates`, public side on the right. Only the snapshot crosses over.

```mermaid
erDiagram
    users ||--o{ event_plans : "owns"
    users ||--o{ event_plan_members : "joined as"
    event_types ||--o{ event_plans : "type of"
    locations ||--o{ event_plans : "held in"
    event_plans ||--o{ event_plan_members : "shared with"
    event_plans ||--o{ event_plan_tasks : "checklist"
    event_plans ||--o{ event_plan_budget_items : "budget"
    event_plans ||--o{ event_plan_milestones : "timeline"
    event_plans ||--o{ event_plan_suppliers : "considers"
    suppliers ||--o{ event_plan_suppliers : "considered in"
    event_plans ||--o{ event_plan_inspirations : "board"
    portfolio_items ||--o{ event_plan_inspirations : "referenced by"
    event_plans ||--o{ event_plan_activities : "history"
    event_plans ||--o{ supplier_inquiries : "sent from"
    event_plans ||--o| event_plan_templates : "published as"
    event_plan_templates ||--|{ event_plan_template_versions : "snapshots"
    event_plan_templates ||--o{ event_plans : "copied into"
    event_plan_templates ||--o{ event_plan_template_views : "seen today"
    event_plan_templates ||--o{ event_plan_template_daily_views : "daily totals"
    event_plan_templates ||--o{ content_reports : "reported in"
    event_plans {
        bigint id PK
        char ulid UK
        bigint owner_user_id FK
        bigint source_template_id FK
        char request_key "UK with owner"
    }
    event_plan_members {
        bigint id PK
        bigint event_plan_id FK
        bigint user_id FK "null while invited"
        varchar role "editor, viewer"
        char token_hash UK
    }
    event_plan_templates {
        bigint id PK
        varchar slug UK
        bigint event_plan_id FK "unique"
        bigint live_version_id
        varchar visibility "private, unlisted, public"
        timestamp hidden_at
    }
    event_plan_template_versions {
        bigint id PK
        bigint event_plan_template_id FK
        int version "UK with template"
        varchar status "unreviewed, pending, approved, rejected, withdrawn"
        json snapshot
    }
```

---

## 5. Table catalogue

| # | Table | Domain | Phase | Soft delete | State |
|---|---|---|---|:-:|---|
| 1 | `users` (extended) | Accounts | 0 (exists) → extended Phase 1 | yes (added Phase 1) | Exists; extension proposed |
| 2 | `password_reset_tokens` | Accounts | 0 | no | **Exists** |
| 3 | `sessions` | Accounts | 0 | no | **Exists** |
| 4 | `personal_access_tokens` | Accounts | 0 | no | **Exists** (reserved) |
| 5 | `cache`, `cache_locks` | Framework | 0 | no | **Exists** |
| 6 | `jobs`, `job_batches`, `failed_jobs` | Framework | 0 | no | **Exists** |
| 7 | `roles` | Accounts | 1 | no | Proposed |
| 8 | `permissions` | Accounts | 1 | no | Proposed |
| 9 | `model_has_roles` | Accounts | 1 | no | Proposed [R] |
| 10 | `model_has_permissions` | Accounts | 1 | no | Proposed [R] |
| 11 | `role_has_permissions` | Accounts | 1 | no | Proposed [R] |
| 12 | `user_profiles` | Accounts | 1 | no | Proposed |
| 13 | `locations` | Reference | 1 | no | Proposed [R] |
| 14 | `supplier_categories` | Reference | 1 | no | Proposed |
| 15 | `event_types` | Reference | 1 | no | Proposed |
| 16 | `consent_texts` | Reference / privacy | 1 | no | Proposed [R] |
| 17 | `platform_settings` | Admin | 1 | no | Proposed |
| 18 | `suppliers` | Suppliers | 1 | yes | Proposed |
| 19 | `supplier_slug_redirects` | Suppliers | 1 | no | Proposed [R] |
| 20 | `supplier_users` | Suppliers | 1 | no | Proposed |
| 21 | `supplier_category_assignments` | Suppliers | 1 | no | Proposed |
| 22 | `supplier_event_types` | Suppliers | 1 | no | Proposed [R] |
| 23 | `supplier_service_areas` (prompt: `supplier_locations`) | Suppliers | 1 | no | Proposed |
| 24 | `supplier_services` | Suppliers | 1 | yes | Proposed |
| 25 | `supplier_packages` | Suppliers | 1 | yes | Proposed |
| 26 | `supplier_verifications` | Suppliers | 1 | no | Proposed |
| 27 | `supplier_verification_evidence` | Suppliers | 1 | no (purged) | Implemented; public ULID added by WP-1.7 migration |
| 28 | `media_assets` | Portfolio | 1 | yes | Proposed |
| 29 | `portfolio_albums` | Portfolio | 1 | yes | Proposed |
| 30 | `portfolio_items` | Portfolio | 1 | yes | Proposed |
| 31 | `supplier_inquiries` | Leads & inquiries | 1 | yes | Proposed |
| 32 | `notifications` | Admin / all | 1 | no | Proposed (see §13 note) |
| 33 | `audit_logs` | Admin | 1 | no | Proposed |
| 34 | `content_reports` | Trust / admin | 1 | no | Proposed |
| 35 | `subscription_plans` | Subscriptions | 1 (catalogue; Free only). Paid plans seeded Phase 4 | no | Proposed (blueprint v2.0.2) |
| 36 | `subscription_features` | Subscriptions | 1 (catalogue) | no | Proposed (blueprint v2.0.2) |
| 37 | `subscription_limits` | Subscriptions | 1 (catalogue) | no | Proposed (blueprint v2.0.2) |
| 38 | `customer_profiles` | Customers | 2 | no | Proposed |
| 39 | `favorites` | Customers | 2 | no | Proposed |
| 40 | `event_requests` | Events | 2 | yes | Proposed |
| 41 | `event_request_services` | Events | 2 | no | Proposed |
| 42 | `inquiry_messages` | Leads & inquiries | 2 | yes | Proposed |
| 43 | `supplier_availability_dates` | Suppliers | 3 | no | Proposed [R] |
| 44 | `lead_matches` | Leads | 3 | no | Proposed |
| 45 | `lead_distributions` | Leads | 3 | no | Proposed |
| 46 | `supplier_proposals` | Leads | 3 | yes | Proposed |
| 47 | `proposal_items` | Leads | 3 | no | Proposed |
| 48 | `supplier_impressions` | Analytics | 3 | no | Proposed |
| 49 | `supplier_contact_clicks` | Analytics | 3 | no | Proposed |
| 50 | `supplier_stats_daily` | Analytics | 3 | no | Proposed [R] |
| 51 | `supplier_subscriptions` | Subscriptions | 4 | no | Proposed |
| 52 | `subscription_payments` | Subscriptions | 4 | no | Proposed |
| 53 | `payment_transactions` | Subscriptions | 4 | no | Proposed |
| 54 | `featured_placements` | Subscriptions | 4 | no | Proposed [R] |
| 55 | `lead_credit_wallets` | Lead credits | 4, **only if validated** [C] | no | Proposed |
| 56 | `lead_credit_transactions` | Lead credits | 4, **only if validated** [C] | no | Proposed |
| 57 | `supplier_reviews` | Trust | 5 (OD-14) | yes | Proposed |
| 58 | `review_responses` | Trust | 5 | yes | Proposed |
| — | `review_reports` | Trust | — | — | **Folded into `content_reports`** [R] |
| 59–70 | `event_plans` and 11 `event_plan_*` tables (§4.8, §6.12) | Event planner | 6 (WP-6.1) | `event_plans` only | **Exists** |

In total, **9 tables exist today** (rows 1–6: `users`, `password_reset_tokens`, `sessions`, `personal_access_tokens`, `cache`, `cache_locks`, `jobs`, `job_batches`, `failed_jobs`). **52 new tables are proposed** (rows 7–58), plus the Phase 1 extension of `users`. One prompt table (`review_reports`) is folded into `content_reports`.

---

## 6. Table specifications

Abbreviations: **N** = nullable, **AI** = auto-increment, **UK** = unique key, **FT** = FULLTEXT index, **std** = the standard `id` / `created_at` / `updated_at` columns. A Default of "—" means no default (`NOT NULL` without a default, or a nullable column that defaults to `NULL`).

### 6.1 Existing Laravel framework tables (Phase 0, exist)

#### `users` (as it exists today)
| Column | Type | N | Default | Notes |
|---|---|:-:|---|---|
| id | BIGINT UNSIGNED AI | no | — | PK |
| name | VARCHAR(255) | no | — | Personal data |
| email | VARCHAR(255) | no | — | UK `users_email_unique`. Personal data |
| email_verified_at | TIMESTAMP | yes | NULL | |
| password | VARCHAR(255) | no | — | bcrypt hash |
| remember_token | VARCHAR(100) | yes | NULL | |
| created_at, updated_at | TIMESTAMP | yes | NULL | |

Phase 1 extends this table (see §6.2).

#### `password_reset_tokens`
Columns `email VARCHAR(255) PK`, `token VARCHAR(255)` (hashed), `created_at TIMESTAMP NULL`. There is no FK: the key is the email address. Rows are short-lived (the token expires per `config/auth.php`). **Personal data:** email. Expired rows are pruned by `auth:clear-resets` on the scheduler [R].

#### `sessions`
Columns `id VARCHAR(255) PK`, `user_id BIGINT UNSIGNED N` (indexed; **there is no declared FK** in the Laravel default migration), `ip_address VARCHAR(45) N`, `user_agent TEXT N`, `payload LONGTEXT`, `last_activity INT` (indexed). Used by Sanctum SPA cookie authentication (blueprint §12).
**Personal data:** raw IP address and user agent. This is the **only** table allowed to hold raw IPs, and it is bounded by the session lifetime plus garbage collection (keep well under the §14.2 limit of 30 days). [R] Keep it without an FK. Laravel deletes a user's sessions on logout or password change, and the account-deletion job must also delete them explicitly.

#### `personal_access_tokens` (Sanctum)
Columns `id`, `tokenable_type VARCHAR(255)` + `tokenable_id BIGINT UNSIGNED` (`morphs`, composite index), `name TEXT`, `token VARCHAR(64) UK` (SHA-256 hash), `abilities TEXT N`, `last_used_at TIMESTAMP N`, `expires_at TIMESTAMP N` (indexed), timestamps. **Reserved for future mobile apps** (§12), and the SPA does not use it. Polymorphic, so there is no FK (a documented exception). The account-deletion job deletes a user's tokens.

#### `cache`, `cache_locks`
Laravel cache store (`key VARCHAR(255) PK`, `value MEDIUMTEXT` / `owner VARCHAR(255)`, `expiration BIGINT` indexed). `cache_locks` backs `Cache::lock()`, which can serialize matching jobs per request [R]. These tables must not hold personal data beyond rate-limiter keys. [R] Rate-limiter keys use hashed identifiers (HMAC of IP or email), not raw values.

#### `jobs`, `job_batches`, `failed_jobs`
Laravel database queue (the queue driver is an [R] default until another is chosen). `failed_jobs.payload` and `exception` can contain serialized models and personal data. [R] Prune with `queue:prune-failed --hours=720` (30 days), and design jobs to carry IDs only, never contact details.

### 6.2 Accounts

#### `users`: Phase 1 extension
**Purpose.** Authentication identity for customers, supplier members and admins. A guest has no row.
Columns added by a Phase 1 migration:

| Column | Type | N | Default | Notes |
|---|---|:-:|---|---|
| ulid | CHAR(26) | no | — | UK. Backfilled for existing rows in the same migration |
| status | VARCHAR(32) | no | `'active'` | `active`, `suspended`, `deactivated` (PHP enum `UserStatus`) |
| last_login_at | TIMESTAMP | yes | NULL | |
| two_factor_secret | TEXT | yes | NULL | Encrypted key of the authenticator app; super admins (WP-9.6) |
| two_factor_recovery_codes | TEXT | yes | NULL | Encrypted cast |
| two_factor_confirmed_at | TIMESTAMP | yes | NULL | |
| deletion_requested_at | TIMESTAMP | yes | NULL | Starts the 30-day grace period (§14.2) |
| deleted_at | TIMESTAMP | yes | NULL | Soft delete |

- **PK** `id`. **UK** `email`, `ulid`. **Index** `(status)`.
- **Relationships.** 1–0..1 `user_profiles`, 1–0..1 `customer_profiles`, 1–N `supplier_users`, N–N `roles` (via `model_has_roles`), 1–N `event_requests`, `favorites`, `supplier_inquiries` (as customer), `audit_logs` (as actor).
- **Constraints (app).** Roles are never assigned from client input (§3.1). `admin` and `super_admin` are assigned only by a super-admin or the CLI.
- **Soft delete: yes.** The account-deletion grace period is 30 days. After that, a scheduled purge job anonymizes or hard-deletes the user. Anonymization replaces `name` and `email` with tombstone values so the unique `email` is released. Business records owned by suppliers stay with the supplier. [TBD] The exact purge versus anonymize split needs legal review (OD-11).

#### Roles and permissions: dependency recommendation
**[R] Use `spatie/laravel-permission`** (current major version, teams feature **disabled**). It is the de-facto Laravel package for role and permission storage, and it adds cached permission lookups and middleware. Gates and Policies (blueprint §13) stay the place where authorization is decided. Spatie only stores the role and capability grants.
**[TBD] Adding the dependency needs owner approval** (it is a new Composer package). The recommendation is that this is decided with the Phase 1 work package.
Supplier membership and business ownership are **not** modeled with Spatie teams. They live in `supplier_users` (§3.1).
*Fallback if rejected:* `roles` and `permissions` with the same columns, plus `role_user (user_id FK cascade, role_id FK cascade, UK(user_id, role_id))` and `permission_role (permission_id FK cascade, role_id FK cascade, UK)`. These have declared FKs and no polymorphism.

#### `roles`: Phase 1
| Column | Type | N | Default | Notes |
|---|---|:-:|---|---|
| id | BIGINT UNSIGNED AI | no | — | PK |
| name | VARCHAR(255) | no | — | `customer`, `supplier`, `admin`, `super_admin` (`guest` is not stored) |
| guard_name | VARCHAR(255) | no | — | `web` (Sanctum SPA uses the session guard) |
| created_at, updated_at | TIMESTAMP | yes | NULL | |

**UK** `(name, guard_name)`. **Soft delete: no.** These are reference rows, seeded and not deleted.

#### `permissions`: Phase 1
Same shape as `roles`. **UK** `(name, guard_name)`. Names are dot-scoped capabilities such as `suppliers.verify`, `taxonomy.manage`, `plans.manage`, `audit.view`, `settings.manage`, `admins.manage`. The full list comes from `USER_ROLES_PERMISSIONS.md` [TBD document]. **Soft delete: no.**

#### `model_has_roles`, `model_has_permissions`, `role_has_permissions`: Phase 1 [R]
- `model_has_roles(role_id FK→roles CASCADE, model_type VARCHAR(255), model_id BIGINT UNSIGNED)`: **PK** `(role_id, model_id, model_type)`, **index** `(model_id, model_type)`.
- `model_has_permissions(permission_id FK→permissions CASCADE, model_type, model_id)`: same keys pattern.
- `role_has_permissions(permission_id FK CASCADE, role_id FK CASCADE)`: **PK** `(permission_id, role_id)`.
- `model_id` is polymorphic (always `App\Models\User` in practice), so there is no FK to `users`. This is a **documented exception**. The account purge job deletes these rows. **Soft delete: no** (pivots).

#### `user_profiles`: Phase 1
**Purpose.** Contact and preference data shared by every role, kept separate so `users` stays an authentication table.

| Column | Type | N | Default | Notes |
|---|---|:-:|---|---|
| std | | | | |
| user_id | BIGINT UNSIGNED | no | — | FK→users **CASCADE**, UK |
| mobile_number | VARCHAR(20) | yes | NULL | E.164 (`+639…`). Personal data |
| mobile_verified_at | TIMESTAMP | yes | NULL | |
| avatar_media_asset_id | BIGINT UNSIGNED | yes | NULL | FK→media_assets **SET NULL** (added after `media_assets` exists) |
| locale | VARCHAR(10) | no | `'en'` | |
| notification_preferences | JSON | yes | NULL | Per-channel toggles. *JSON justified:* a small settings blob that is never queried |

**Soft delete: no.** It follows the user: cascade, or anonymized with the user.

### 6.3 Reference data and platform configuration

#### `locations`: Phase 1 [R]
**Purpose.** Curated Philippine place hierarchy (PSGC-coded). It is the single location reference for supplier base locations, service areas, event requests, inquiries, albums and location pages (M04).

| Column | Type | N | Default | Notes |
|---|---|:-:|---|---|
| std | | | | |
| parent_id | BIGINT UNSIGNED | yes | NULL | FK→locations **RESTRICT** (NULL for a region) |
| province_id | BIGINT UNSIGNED | yes | NULL | FK→locations **RESTRICT**. Denormalized province ancestor for cities, municipalities and barangays; NULL for regions and provinces. Speeds up §7.3 "covers whole province" |
| psgc_code | VARCHAR(12) | yes | NULL | UK. Official PSGC code (10-digit in current releases). NULL only for admin-created non-PSGC rows (discouraged) |
| type | VARCHAR(32) | no | — | `region`, `province`, `city`, `municipality`, `barangay` |
| name | VARCHAR(150) | no | — | Official name |
| slug | VARCHAR(160) | no | — | UK, globally unique (e.g. `kabankalan-city`). The seeder disambiguates collisions with a province suffix |
| psgc_release | VARCHAR(32) | yes | NULL | Dataset release the row came from (audit trail for updates) |
| is_active | TINYINT(1) | no | 0 | Selectable in pickers and searchable. Only launch-area rows start active |
| sort_order | INT UNSIGNED | no | 0 | |

- **Indexes.** UK `psgc_code`, UK `slug`, `(parent_id, type)`, `(province_id)`, `(type, is_active)`.
- **Constraints (app).** `parent` type must be one level above (region > province > city/municipality > barangay). `province_id` is maintained by the seeder or the admin service. MySQL cannot express the hierarchy rule.
- **Location pages.** A public location page and sitemap entry exist only when ≥ 1 eligible supplier serves the location (no thin pages). This is computed, not stored.
- **Soft delete: no.** Rows are deactivated with `is_active = 0`. Deletion is RESTRICTed by every referencing FK.

#### `supplier_categories`: Phase 1
**Purpose.** Admin-configurable service categories (§1.5 [R] launch list). This is the taxonomy *entity*. Assignment to suppliers is `supplier_category_assignments`.

| Column | Type | N | Default | Notes |
|---|---|:-:|---|---|
| std | | | | |
| name | VARCHAR(100) | no | — | e.g. "Photography" |
| slug | VARCHAR(120) | no | — | UK. Used in URLs (`?category=photography`) |
| description | TEXT | yes | NULL | Used on the category page (M03) |
| icon_key | VARCHAR(64) | yes | NULL | Design-system icon name, not a file |
| is_active | TINYINT(1) | no | 1 | |
| sort_order | INT UNSIGNED | no | 0 | |

**Indexes.** UK `slug`, `(is_active, sort_order)`. **Soft delete: no.** Deactivate instead, and deletion is RESTRICTed by references. [R] It stays flat (no `parent_id`) until sub-categories are justified.

#### `event_types`: Phase 1
**Purpose.** Event-type dimension (Wedding, Birthday, Debut, Christening, Anniversary, Corporate, Other: §1.5), separate from category. Same columns as `supplier_categories` without `description` and `icon_key`. **UK** `slug`. **Soft delete: no.**

#### `consent_texts`: Phase 1 [R]
**Purpose.** Stores each version of consent wording so every consent row can prove exactly what the person agreed to (§14.3 [C]: "stored with timestamp and wording version").

| Column | Type | N | Default | Notes |
|---|---|:-:|---|---|
| std | | | | |
| consent_key | VARCHAR(64) | no | — | e.g. `inquiry.share_with_supplier`, `event_request.share_with_matched_suppliers`, `account.terms_privacy` |
| version | VARCHAR(32) | no | — | e.g. `2027-01-v1` |
| body | TEXT | no | — | Exact wording shown |
| body_sha256 | CHAR(64) | no | — | Integrity check |
| effective_at | TIMESTAMP | no | — | |
| retired_at | TIMESTAMP | yes | NULL | |

**UK** `(consent_key, version)`. **Constraints (app).** Rows are **immutable** once referenced: a wording change creates a new version. **Soft delete: no.** Deletion is RESTRICTed by the referencing FKs.

#### `platform_settings`: Phase 1
**Purpose.** Admin-editable operational parameters (§8.4, §10.4), e.g. `lead_max_suppliers_per_category` = 5, `lead_budget_tolerance` = 1.20, `matching_require_verified` = true, `subscription_grace_days` = 7.

| Column | Type | N | Default | Notes |
|---|---|:-:|---|---|
| std | | | | |
| setting_key | VARCHAR(100) | no | — | UK |
| value | JSON | no | — | *JSON justified:* typed scalar or small object, read through a typed accessor |
| value_type | VARCHAR(32) | no | — | `integer`, `decimal`, `boolean`, `string`, `json` |
| description | VARCHAR(255) | yes | NULL | |
| is_public | TINYINT(1) | no | 0 | Whether it may be exposed to the SPA |
| updated_by_user_id | BIGINT UNSIGNED | yes | NULL | FK→users **SET NULL** |

**Constraints (app).** Value validation per key. Every change is written to `audit_logs`. The values are cached and the cache is invalidated on update. **Soft delete: no.**

### 6.4 Suppliers

#### `suppliers`: Phase 1
**Purpose.** A supplier business and its public landing page (`/suppliers/{slug}`).

| Column | Type | N | Default | Notes |
|---|---|:-:|---|---|
| std | | | | |
| ulid | CHAR(26) | no | — | UK. Used in storage paths (§15) and the API |
| slug | VARCHAR(160) | no | — | UK. Lowercase, stable (FR-02) |
| name | VARCHAR(150) | no | — | FT |
| tagline | VARCHAR(160) | yes | NULL | FT |
| description | TEXT | yes | NULL | FT |
| base_location_id | BIGINT UNSIGNED | yes | NULL | FK→locations **RESTRICT**. City or municipality (base ≠ service areas, FR-03). Required before submission (app) |
| address_line | VARCHAR(255) | yes | NULL | Business address. Displayed only if `show_address` |
| show_address | TINYINT(1) | no | 0 | |
| public_email | VARCHAR(255) | yes | NULL | Public business contact, entered by the supplier for publication |
| public_phone | VARCHAR(20) | yes | NULL | Public business contact |
| facebook_url, instagram_url, tiktok_url, website_url | VARCHAR(255) | yes | NULL | Validated URLs (allowlisted hosts for social links) |
| years_in_business | SMALLINT UNSIGNED | yes | NULL | Supplier-declared |
| logo_media_asset_id | BIGINT UNSIGNED | yes | NULL | FK→media_assets **SET NULL** (added after `media_assets`) |
| cover_media_asset_id | BIGINT UNSIGNED | yes | NULL | FK→media_assets **SET NULL** |
| status | VARCHAR(32) | no | `'draft'` | `draft`, `pending_review`, `published`, `unpublished`, `suspended`, `rejected` (§4.4) |
| status_reason | TEXT | yes | NULL | Latest admin reason (rejection, suspension). Private |
| submitted_at, published_at, suspended_at | TIMESTAMP | yes | NULL | |
| verification_status | VARCHAR(32) | no | `'not_submitted'` | Denormalized from the latest `supplier_verifications` row (§4.4) |
| verified_at | TIMESTAMP | yes | NULL | |
| completeness_score | TINYINT UNSIGNED | no | 0 | 0–100, recomputed on profile change (§7.4) |
| min_package_price | DECIMAL(12,2) | yes | NULL | Denormalized min `price_from` of active packages (price sort, budget filter) |
| last_activity_at | TIMESTAMP | yes | NULL | Ranking signal (§7.4) |
| views_30d | INT UNSIGNED | no | 0 | Refreshed nightly from `supplier_stats_daily` ("Most viewed" sort). 0 until Phase 3 |
| created_by_user_id | BIGINT UNSIGNED | yes | NULL | FK→users **SET NULL** |
| deleted_at | TIMESTAMP | yes | NULL | Soft delete |

- **Indexes.** UK `ulid`, UK `slug`, **FULLTEXT `suppliers_search_ft (name, tagline, description)`** (MySQL only), `(status, deleted_at, verification_status)`, `(base_location_id)`, `(name)` (prefix `LIKE 'abc%'`), `(published_at)`, `(min_package_price)`.
- **Relationships.** members (`supplier_users`), categories, event types, service areas, services, packages, albums, portfolio items, media, verifications, inquiries, lead matches and distributions, proposals, subscriptions, reviews, analytics.
- **Constraints.** CHECK `completeness_score BETWEEN 0 AND 100` (MySQL). State transitions are enforced by a state machine in the domain service (app). Public eligibility (§7.2) is a query scope: `status='published' AND deleted_at IS NULL AND EXISTS active category AND EXISTS service area`.
- **Soft delete: yes.** User-generated business entity. A soft-deleted supplier disappears from every public surface and sitemap immediately.

#### `supplier_slug_redirects`: Phase 1 [R]
**Purpose.** FR-02: a slug change creates a redirect (301) from the old slug.
Columns: std, `old_slug VARCHAR(160)` **UK**, `supplier_id` FK→suppliers **CASCADE**.
**Constraints (app).** `old_slug` must not equal any current `suppliers.slug`. If a new supplier claims a slug that exists as a redirect, the redirect row is removed and the event is audited. **Soft delete: no.**

#### `supplier_users`: Phase 1
**Purpose.** Membership of users in supplier businesses. It is the basis of every ownership check (§13).

| Column | Type | N | Default | Notes |
|---|---|:-:|---|---|
| std | | | | |
| supplier_id | BIGINT UNSIGNED | no | — | FK→suppliers **CASCADE** |
| user_id | BIGINT UNSIGNED | no | — | FK→users **CASCADE** |
| role | VARCHAR(32) | no | `'owner'` | `owner`, `staff` (staff disabled until OD-10) |
| invited_by_user_id | BIGINT UNSIGNED | yes | NULL | FK→users **SET NULL** |
| accepted_at | TIMESTAMP | yes | NULL | |

**UK** `(supplier_id, user_id)`. **Index** `(user_id)`. **Constraints (app).** Exactly one `owner` per supplier, enforced in the membership service under a row lock on `suppliers`. The last owner cannot be removed. **Soft delete: no** (pivot).

#### `supplier_category_assignments`: Phase 1
Columns: std, `supplier_id` FK→suppliers **CASCADE**, `supplier_category_id` FK→supplier_categories **RESTRICT**, `is_primary TINYINT(1) default 0`, `sort_order INT UNSIGNED default 0`.
**UK** `(supplier_id, supplier_category_id)`. **Index** `(supplier_category_id, supplier_id)` (category-page lookups). **Constraints (app).** At most one `is_primary` per supplier. At least one assignment before submission. **Soft delete: no.**

#### `supplier_event_types`: Phase 1 [R]
**Purpose.** Lets search filter by event type (FR-01, §7.1).
Columns: std, `supplier_id` FK **CASCADE**, `event_type_id` FK→event_types **RESTRICT**. **UK** `(supplier_id, event_type_id)`. **Index** `(event_type_id, supplier_id)`. **Soft delete: no.**

#### `supplier_service_areas`: Phase 1 (prompt: `supplier_locations`)
**Purpose.** Locations a supplier serves. Selecting a **province** row means the supplier covers the whole province (§7.3).
Columns: std, `supplier_id` FK→suppliers **CASCADE**, `location_id` FK→locations **RESTRICT**.
**UK** `(supplier_id, location_id)`. **Index** `(location_id, supplier_id)`.
**Constraints (app).** Location type ∈ {province, city, municipality}, and it must be `is_active`. The count is ≤ the entitlement `service_areas.max`, checked under a row lock on the supplier. **Soft delete: no.**

#### `supplier_services`: Phase 1
**Purpose.** Individual services offered (searchable by name, §7.3).

| Column | Type | N | Default | Notes |
|---|---|:-:|---|---|
| std | | | | |
| ulid | CHAR(26) | no | — | UK |
| supplier_id | BIGINT UNSIGNED | no | — | FK→suppliers **CASCADE** |
| supplier_category_id | BIGINT UNSIGNED | no | — | FK→supplier_categories **RESTRICT** |
| name | VARCHAR(150) | no | — | FT |
| description | TEXT | yes | NULL | FT |
| price_from | DECIMAL(12,2) | yes | NULL | |
| price_to | DECIMAL(12,2) | yes | NULL | |
| price_unit | VARCHAR(32) | yes | NULL | `per_event`, `per_hour`, `per_day`, `per_head`, `per_item` |
| is_active | TINYINT(1) | no | 1 | |
| removed_at | TIMESTAMP | yes | NULL | Set while an admin keeps it offline (WP-9.33) |
| sort_order | INT UNSIGNED | no | 0 | |
| deleted_at | TIMESTAMP | yes | NULL | |

**Indexes.** UK `ulid`, **FULLTEXT `supplier_services_search_ft (name, description)`**, `(supplier_id, is_active)`, `(supplier_category_id)`.
**Constraints.** CHECK `price_from >= 0`, CHECK `price_to IS NULL OR price_from IS NULL OR price_to >= price_from` (MySQL). The service's category must be one of the supplier's assigned categories (app). **Soft delete: yes.**

#### `supplier_packages`: Phase 1
**Purpose.** Priced packages shown on the profile and used by the budget filter (§7.3) and matching (§8.3).

| Column | Type | N | Default | Notes |
|---|---|:-:|---|---|
| std | | | | |
| ulid | CHAR(26) | no | — | UK |
| supplier_id | BIGINT UNSIGNED | no | — | FK→suppliers **CASCADE** |
| supplier_category_id | BIGINT UNSIGNED | yes | NULL | FK→supplier_categories **RESTRICT** |
| supplier_service_id | BIGINT UNSIGNED | yes | NULL | FK→supplier_services **SET NULL** |
| name | VARCHAR(150) | no | — | |
| description | TEXT | yes | NULL | |
| price_type | VARCHAR(32) | no | `'starting_at'` | `fixed`, `starting_at`, `range`, `on_request` |
| price_from | DECIMAL(12,2) | yes | NULL | NULL only when `on_request` |
| price_to | DECIMAL(12,2) | yes | NULL | `range` only |
| price_unit | VARCHAR(32) | yes | NULL | What the price is for (`PriceUnit`); WP-9.17 |
| min_guests, max_guests | SMALLINT UNSIGNED | yes | NULL | |
| inclusions | JSON | yes | NULL | Ordered list of short strings. *JSON justified:* display-only, never filtered |
| details | JSON | yes | NULL | Optional: `price_basis`, `exclusions[]`, `extra_charges`, `duration`, `turnaround`, `areas`, `terms`. *JSON justified:* display-only, never filtered; WP-9.17 |
| is_active | TINYINT(1) | no | 1 | |
| removed_at | TIMESTAMP | yes | NULL | Set while an admin keeps it offline (WP-9.33) |
| sort_order | INT UNSIGNED | no | 0 | |
| deleted_at | TIMESTAMP | yes | NULL | |

**Indexes.** UK `ulid`, `(supplier_id, is_active)`, `(supplier_category_id, price_from)`.
**Constraints.** CHECKs as for services (price ≥ 0, `price_to ≥ price_from`, `max_guests ≥ min_guests`). `price_from` is required unless `on_request` (app). Saving a package refreshes `suppliers.min_package_price` (app, same transaction). **Soft delete: yes.**

#### `supplier_verifications`: Phase 1
**Purpose.** History of verification requests and decisions. Verification is independent of publication (§4.4). A supplier with no row is in the implicit state `not_submitted`.

| Column | Type | N | Default | Notes |
|---|---|:-:|---|---|
| std | | | | |
| ulid | CHAR(26) | no | — | UK |
| supplier_id | BIGINT UNSIGNED | no | — | FK→suppliers **RESTRICT** (history kept) |
| status | VARCHAR(32) | no | `'pending'` | `pending`, `needs_info`, `verified`, `rejected`, `revoked` |
| submitted_by_user_id | BIGINT UNSIGNED | yes | NULL | FK→users **SET NULL** |
| submitted_at | TIMESTAMP | no | — | |
| supplier_note | TEXT | yes | NULL | Supplier's explanation of the evidence |
| reviewed_by_user_id | BIGINT UNSIGNED | yes | NULL | FK→users **SET NULL** |
| reviewed_at | TIMESTAMP | yes | NULL | |
| decision_reason | TEXT | yes | NULL | Required for `needs_info`, `rejected` and `revoked` (app, FR-11) |
| evidence_purge_after | DATE | yes | NULL | `reviewed_at` + 90 days (§14.2) unless disputed |
| is_disputed | TINYINT(1) | no | 0 | Suspends the purge |

**Indexes.** UK `ulid`, `(supplier_id, created_at)`, `(status, submitted_at)` (admin queue), `(evidence_purge_after)`.
**Constraints (app).** At most one open (`pending` / `needs_info`) verification per supplier, enforced under a supplier row lock. Each decision updates `suppliers.verification_status` and `verified_at` in the same transaction and writes `audit_logs`. **Soft delete: no.** This is an audit-relevant history, kept for the supplier's lifetime. The evidence itself is purged.

#### `supplier_verification_evidence`: Phase 1 [R]
**Purpose.** Proof that the supplier's business is real and actively operating (OD-02 approved 2026-12-19). Suppliers may upload a private file or provide an HTTPS link; an administrator manually reviews and accepts or rejects the verification. Government IDs are not required or accepted.
Columns: std, `ulid CHAR(26)` UK (public evidence reference), `supplier_verification_id` FK→supplier_verifications **CASCADE**, `evidence_type VARCHAR(32)` (application classification: `business_document`, `business_page`, `portfolio`, `other`), `url VARCHAR(500) N`, `media_asset_id` FK→media_assets **SET NULL** N (private disk, `collection = verification_evidence`), `note VARCHAR(500) N`.
**Constraints (app).** Exactly one of `url` or `media_asset_id` is set. `evidence_type` is one of the four classification values above; the content itself is flexible business-activity proof. The UI warns against uploading personal identity documents, and an admin can remove inappropriate evidence with a reason. **Soft delete: no.** Evidence rows and private files are hard-deleted by the purge job on `evidence_purge_after`.

#### `supplier_availability_dates`: implemented (WP-9.20, WP-9.50)
**Purpose.** What a supplier said about a date, used by matching (§8.3 #3) and the availability filter (§7.3). "No row" means available-unknown, never "available".
Columns: std, `supplier_id` FK **CASCADE**, `availability_date DATE`, `status` (`available`, `limited`, `unavailable`), `private_notes VARCHAR(255) N`, `bookings SMALLINT UNSIGNED` (default 0, WP-9.51). How many fit in a day is `suppliers.events_per_day SMALLINT UNSIGNED N`.
**UK** `(supplier_id, availability_date)`. **Index** `(availability_date, status, supplier_id)`. **Soft delete: no.** Past dates are pruned after 90 days [R].
[TBD] If the owner wants the §7.1 "service availability" filter in the Phase 1 MVP, this table moves to Phase 1.

### 6.5 Portfolio and media

#### `media_assets`: Phase 1
**Purpose.** Metadata for every stored file. **No binaries in MySQL** [C] (§15).

| Column | Type | N | Default | Notes |
|---|---|:-:|---|---|
| std | | | | |
| ulid | CHAR(26) | no | — | UK. Used in the storage path |
| supplier_id | BIGINT UNSIGNED | yes | NULL | FK→suppliers **CASCADE**. NULL for user avatars |
| uploaded_by_user_id | BIGINT UNSIGNED | yes | NULL | FK→users **SET NULL** |
| collection | VARCHAR(32) | no | — | `portfolio`, `logo`, `cover`, `avatar`, `verification_evidence`, `payment_proof` |
| disk | VARCHAR(32) | no | — | `local` (private) or `s3` (provider OD-09) |
| path | VARCHAR(500) | no | — | Server-generated original path (`suppliers/{supplier_ulid}/portfolio/{asset_ulid}/original.ext`). Client filenames are never used |
| visibility | VARCHAR(32) | no | `'private'` | `private`, `public` (variants are published only after processing) |
| mime_type | VARCHAR(100) | no | — | Sniffed on the server |
| size_bytes | BIGINT UNSIGNED | no | — | Storage usage indicator = sum per supplier |
| width, height | INT UNSIGNED | yes | NULL | |
| checksum_sha256 | CHAR(64) | no | — | Duplicate detection |
| variants | JSON | yes | NULL | `{thumb:{path,w,h,bytes}, card:{…}, large:{…}}`. *JSON justified:* fixed small map, read together, never filtered |
| processing_status | VARCHAR(32) | no | `'pending'` | `pending`, `processing`, `ready`, `failed` |
| processing_error | VARCHAR(500) | yes | NULL | |
| exif_stripped_at | TIMESTAMP | yes | NULL | Must be set before `visibility = public` (app) |
| deleted_at | TIMESTAMP | yes | NULL | |

**Indexes.** UK `ulid`, `(supplier_id, collection)`, `(checksum_sha256)`, `(processing_status)`.
**Constraints.** CHECK `size_bytes <= 52428800` for portfolio images. App enforces this too (≤ 50 MB, JPEG/PNG/WebP, dimension limits, §15). [R] `original_filename` is **not stored**, so client metadata is not retained.
**Soft delete: yes.** A purge job deletes the files from disk and then hard-deletes the row after a grace window [R 7 days]. `payment_proof` and `verification_evidence` assets follow their parent's retention.

#### `portfolio_albums`: Phase 1
**Purpose.** Optional grouping of portfolio items (e.g. one event).
Columns: std, `ulid` UK, `supplier_id` FK **CASCADE**, `title VARCHAR(150)`, `description TEXT N`, `event_type_id` FK→event_types **SET NULL** N, `location_id` FK→locations **SET NULL** N, `event_month DATE N` (first-of-month only; precision is deliberately coarse), `cover_portfolio_item_id` FK→portfolio_items **SET NULL** N (added after `portfolio_items`), `visibility VARCHAR(32) default 'visible'` (`visible`, `hidden`), `sort_order INT UNSIGNED default 0`, `deleted_at`.
**Indexes.** UK `ulid`, `(supplier_id, sort_order)`. **Soft delete: yes.** Deleting an album sets the items' `portfolio_album_id` to NULL (FK SET NULL on items) and does not delete the photos.

#### `portfolio_items`: Phase 1
**Purpose.** Showcased work: a processed image, or an allowlisted external video link (§15: no video uploads).

| Column | Type | N | Default | Notes |
|---|---|:-:|---|---|
| std | | | | |
| ulid | CHAR(26) | no | — | UK |
| supplier_id | BIGINT UNSIGNED | no | — | FK→suppliers **CASCADE**. Denormalized for counting and locking |
| portfolio_album_id | BIGINT UNSIGNED | yes | NULL | FK→portfolio_albums **SET NULL** |
| item_type | VARCHAR(32) | no | `'image'` | `image`, `video_link` |
| media_asset_id | BIGINT UNSIGNED | yes | NULL | FK→media_assets **RESTRICT**, UK. Required for `image` |
| external_video_url | VARCHAR(500) | yes | NULL | Required for `video_link`. Hosts allowlisted (YouTube, Vimeo, Facebook) |
| caption | VARCHAR(300) | yes | NULL | |
| alt_text | VARCHAR(300) | yes | NULL | Accessibility (NFR-02) |
| visibility | VARCHAR(32) | no | `'visible'` | `visible`, `hidden` (by supplier), `hidden_by_plan` (§10.4) |
| moderation_status | VARCHAR(32) | no | `'approved'` | `approved`, `flagged`, `removed` (admin takedown) |
| rights_attested_at | TIMESTAMP | no | — | Supplier attests rights and consent (§3.3) |
| sort_order | INT UNSIGNED | no | 0 | |
| deleted_at | TIMESTAMP | yes | NULL | |

**Indexes.** UK `ulid`, UK `media_asset_id`, `(supplier_id, visibility, sort_order)`, `(portfolio_album_id, sort_order)`.
**Constraints.** Exactly one of `media_asset_id` / `external_video_url` according to `item_type` (app; the CHECK is avoided because of the FK action). The **photo limit** is enforced in a transaction with `SELECT … FOR UPDATE` on the supplier row (§15, §7). The media asset must belong to the same supplier (app).
**Soft delete: yes.**

### 6.6 Customers

#### `customer_profiles`: Phase 2
**Purpose.** Customer-specific preferences. Contact data is in `user_profiles`.
Columns: std, `user_id` FK→users **CASCADE** **UK**, `default_location_id` FK→locations **SET NULL** N, `preferred_contact_method VARCHAR(32) N` (`email`, `mobile_call`, `sms`, `messenger`, `viber` [R]), `onboarded_at TIMESTAMP N`.
**Soft delete: no.** It follows the user.

#### `favorites`: Phase 2
**Purpose.** Saved suppliers (M16).
Columns: `id`, `user_id` FK→users **CASCADE**, `supplier_id` FK→suppliers **CASCADE**, `created_at TIMESTAMP` (no `updated_at`).
**UK** `(user_id, supplier_id)`. **Index** `(supplier_id)`. **Constraints (app).** The favorites list hides suppliers that are not publicly eligible. A supplier never sees *who* saved them; only aggregate counts are allowed [R]. **Soft delete: no.**

#### `portfolio_appreciations`: Phase 2 (WP-2.3, implemented)
**Purpose.** A signed-in user's appreciation of a portfolio photo.
Columns: `id`, `user_id` FK→users **CASCADE**, `portfolio_item_id` FK→portfolio_items **CASCADE**, timestamps. **UK** `(user_id, portfolio_item_id)`. **Index** `(portfolio_item_id)`. `portfolio_items.appreciations_count` moves only when a row is really inserted or deleted. Never used for ranking; nobody sees *who* appreciated. **Soft delete: no.**

#### `portfolio_views`: Phase 2 (WP-2.3, implemented)
**Purpose.** De-duplicates photo views: one row per visitor per photo per day.
Columns: `id`, `portfolio_item_id` FK→portfolio_items **CASCADE**, `visitor_hash CHAR(64)` (keyed daily SHA-256 of the user id, or IP + user agent; no raw IP or user agent stored), `viewed_on DATE`, `created_at`. **UK** `(portfolio_item_id, visitor_hash)`. **Index** `(viewed_on)`. Rows older than 2 days are pruned (`model:prune`); the count lives on `portfolio_items.views_count`.

### 6.7 Events

#### `event_requests`: Phase 2 (capture); matching from Phase 3
**Purpose.** One customer event with one or more requested service categories (FR-06).

| Column | Type | N | Default | Notes |
|---|---|:-:|---|---|
| std | | | | |
| ulid | CHAR(26) | no | — | UK |
| customer_user_id | BIGINT UNSIGNED | no | — | FK→users **RESTRICT** (an account purge anonymizes requests first) |
| event_type_id | BIGINT UNSIGNED | no | — | FK→event_types **RESTRICT** |
| event_date | DATE | no | — | |
| event_time | TIME | yes | NULL | Start time (WP-9.53); also on `supplier_inquiries`, `event_plans`, `supplier_quotations` |
| location_id | BIGINT UNSIGNED | no | — | FK→locations **RESTRICT**. City or municipality |
| venue_note | VARCHAR(255) | yes | NULL | Free text. Personal (may be a home address). Never shown before a reveal |
| guest_count | SMALLINT UNSIGNED | yes | NULL | |
| budget_total | DECIMAL(12,2) | yes | NULL | Shown to suppliers only as a band (§8.5) |
| notes | TEXT | yes | NULL | |
| contact_name | VARCHAR(150) | no | — | Snapshot of the contact the customer chose to share. Personal |
| contact_email | VARCHAR(255) | yes | NULL | Personal |
| contact_mobile | VARCHAR(20) | yes | NULL | Personal |
| preferred_contact_method | VARCHAR(32) | yes | NULL | |
| status | VARCHAR(32) | no | `'draft'` | `draft`, `submitted`, `matching`, `open`, `closed`, `expired`, `cancelled`, `rejected_spam` (§8.2) |
| consent_text_id | BIGINT UNSIGNED | yes | NULL | FK→consent_texts **RESTRICT**. Required at `submitted` |
| consent_given_at | TIMESTAMP | yes | NULL | |
| consent_ip_hash | CHAR(64) | yes | NULL | |
| consent_withdrawn_at | TIMESTAMP | yes | NULL | Withdrawal stops further distribution |
| submitted_at, matched_at, closed_at, cancelled_at | TIMESTAMP | yes | NULL | |
| flagged_by_user_id | BIGINT UNSIGNED | yes | NULL | FK→users **SET NULL** (admin spam flag) |
| admin_note | TEXT | yes | NULL | Private to admins |
| anonymized_at | TIMESTAMP | yes | NULL | Set by the retention job (event_date + 12 months, §14.2) |
| deleted_at | TIMESTAMP | yes | NULL | |

**Indexes.** UK `ulid`, `(customer_user_id, status)`, `(status, event_date)` (expiry job, admin monitor), `(location_id, event_date)`, `(event_type_id)`.
**Constraints.** CHECK `guest_count > 0`, CHECK `budget_total >= 0` (MySQL). At least one of `contact_email` / `contact_mobile` (app). Consent is required before `submitted` (app). `event_date` must be ≥ today at submission (app). **Soft delete: yes.**

#### `event_request_services`: Phase 2
**Purpose.** Requested categories in one request (Catering, Photography, …), with an optional budget per service [R].
Columns: std, `event_request_id` FK→event_requests **CASCADE**, `supplier_category_id` FK→supplier_categories **RESTRICT**, `budget_allocated DECIMAL(12,2) N`, `notes VARCHAR(500) N`, `status VARCHAR(32) default 'open'` (`open`, `fulfilled`, `cancelled`, `no_match`).
**UK** `(event_request_id, supplier_category_id)`. **Index** `(supplier_category_id)`. **Constraints.** CHECK `budget_allocated >= 0`. **Soft delete: no.** These are pure child rows of the request.

### 6.8 Leads, inquiries and proposals

#### `supplier_inquiries`: Phase 1
**Purpose.** Direct inquiry from a guest or a customer to one supplier (§9.1).

| Column | Type | N | Default | Notes |
|---|---|:-:|---|---|
| std | | | | |
| ulid | CHAR(26) | no | — | UK |
| supplier_id | BIGINT UNSIGNED | no | — | FK→suppliers **RESTRICT** |
| supplier_package_id | BIGINT UNSIGNED | yes | NULL | FK→supplier_packages **SET NULL** (inquiry about a package) |
| customer_user_id | BIGINT UNSIGNED | yes | NULL | FK→users **SET NULL**. **Added in Phase 2.** NULL means a guest |
| contact_name | VARCHAR(150) | no | — | Personal |
| contact_email | VARCHAR(255) | yes | NULL | Personal |
| contact_mobile | VARCHAR(20) | yes | NULL | Personal |
| preferred_contact_method | VARCHAR(32) | yes | NULL | |
| contact_verified_at | TIMESTAMP | yes | NULL | Guest contact verification (OD-03 default) |
| event_type_id | BIGINT UNSIGNED | yes | NULL | FK→event_types **RESTRICT** |
| event_date | DATE | yes | NULL | |
| location_id | BIGINT UNSIGNED | yes | NULL | FK→locations **RESTRICT** |
| guest_count | SMALLINT UNSIGNED | yes | NULL | |
| budget | DECIMAL(12,2) | yes | NULL | |
| message | TEXT | no | — | |
| status | VARCHAR(32) | no | `'new'` | `new`, `viewed`, `responded`, `closed` (§9.2) |
| outcome | VARCHAR(32) | yes | NULL | `booked`, `not_booked`, `no_response`, `spam`. Self-reported, analytics only |
| viewed_at, responded_at, closed_at | TIMESTAMP | yes | NULL | |
| outcome_reminded_at | TIMESTAMP | yes | NULL | The supplier was asked for the outcome after the event (WP-9.16) |
| reply_reminded_at | TIMESTAMP | yes | NULL | The supplier was reminded that nobody opened this inquiry (WP-9.35) |
| consent_text_id | BIGINT UNSIGNED | no | — | FK→consent_texts **RESTRICT** |
| consent_given_at | TIMESTAMP | no | — | |
| ip_hash | CHAR(64) | yes | NULL | Rate-limit and spam analysis. Never a raw IP |
| spam_score | TINYINT UNSIGNED | no | 0 | Heuristic 0–100 |
| is_spam_flagged | TINYINT(1) | no | 0 | |
| anonymized_at | TIMESTAMP | yes | NULL | Retention job |
| deleted_at | TIMESTAMP | yes | NULL | |

**Indexes.** UK `ulid`, `(supplier_id, status, created_at)` (inbox), `(customer_user_id, created_at)`, `(contact_email, created_at)` (duplicate and spam heuristic), `(ip_hash, created_at)`.
**Constraints.** CHECKs `guest_count > 0`, `budget >= 0`, `spam_score <= 100`. At least one contact channel (app). A supplier member cannot inquire to their own business (policy). `outcome` is only set when `status = closed` (app). **Soft delete: yes.**

#### `inquiry_messages`: Phase 2
**Purpose.** A short text exchange within an inquiry (§9.3). It is not a general chat product.
Columns: std, `ulid` UK, `supplier_inquiry_id` FK→supplier_inquiries **CASCADE** N, `lead_distribution_id` FK→lead_distributions **CASCADE** N (WP-8.3; exactly one of the two is set), `sender_user_id` FK→users **SET NULL** N, `sender_role VARCHAR(32)` (`customer`, `supplier`, `system`), `body TEXT` (≤ 2,000 characters, app), `read_at TIMESTAMP N`, `deleted_at`.
**Index** `(supplier_inquiry_id, created_at)`. **Constraints (app).** Text only, no attachments (MVP). Rate-limited. The sender must be a party to the inquiry (a guest inquiry has no customer messaging until it is linked to an account). **Soft delete: yes** (moderation).

#### `lead_matches`: Phase 3
**Purpose.** Auditable record of **every candidate considered** per requested category, with score and reasons (§8.4).

| Column | Type | N | Default | Notes |
|---|---|:-:|---|---|
| std | | | | |
| event_request_id | BIGINT UNSIGNED | no | — | FK→event_requests **CASCADE** (denormalized for queries) |
| event_request_service_id | BIGINT UNSIGNED | no | — | FK→event_request_services **CASCADE** |
| supplier_id | BIGINT UNSIGNED | no | — | FK→suppliers **CASCADE** |
| score | DECIMAL(8,4) | yes | NULL | §7.4 relevance |
| rank_position | SMALLINT UNSIGNED | yes | NULL | |
| is_selected | TINYINT(1) | no | 0 | Selected within the N-per-category cap |
| exclusion_reason | VARCHAR(32) | yes | NULL | `category`, `location`, `unavailable`, `budget`, `not_verified`, `not_published`, `nobody_to_answer`, `lead_cap`, `already_holding`, `cap_reached` |
| criteria | JSON | yes | NULL | Snapshot of the criteria evaluation. *JSON justified:* audit snapshot, never queried |
| lead_distribution_id | BIGINT UNSIGNED | yes | NULL | FK→lead_distributions **SET NULL** |
| matched_at | TIMESTAMP | no | — | |

**UK** `(event_request_service_id, supplier_id)` (idempotent re-runs). **Indexes** `(event_request_id)`, `(supplier_id, matched_at)`.
**Soft delete: no** (log). Retention follows the parent request.

#### `lead_distributions`: Phase 3
**Purpose.** One row per supplier that actually **receives** a request. A supplier matched in several categories of the same request gets **one** lead, and the categories it covers are the selected `lead_matches` rows.

| Column | Type | N | Default | Notes |
|---|---|:-:|---|---|
| std | | | | |
| ulid | CHAR(26) | no | — | UK |
| event_request_id | BIGINT UNSIGNED | no | — | FK→event_requests **RESTRICT** |
| supplier_id | BIGINT UNSIGNED | no | — | FK→suppliers **RESTRICT** |
| status | VARCHAR(32) | no | `'delivered'` | `delivered`, `viewed`, `responded`, `declined`, `expired`, `invalidated` |
| delivered_at | TIMESTAMP | no | — | |
| viewed_at, responded_at, declined_at | TIMESTAMP | yes | NULL | |
| decline_reason | VARCHAR(32) | yes | NULL | Declining is always free (FR-08) |
| contact_shared_at | TIMESTAMP | yes | NULL | When the customer's contact became visible to this supplier (§8.5). Set **only by a customer action**, never by the supplier submitting a proposal |
| contact_shared_via | VARCHAR(32) | yes | NULL | `proposal_accepted` (customer accepted this supplier's proposal) or `customer_shared` (customer chose "Share my contact") |
| contact_shared_by_user_id | BIGINT UNSIGNED | yes | NULL | FK→users **SET NULL**. Must be the request's customer (app) |
| invalidated_reason | VARCHAR(32) | yes | NULL | `spam`, `duplicate`, `invalid`, which triggers the refund rule (§9.6) |

**Contact-share rule (blueprint v2.0.2 §8.5).** The customer's contact (the `event_requests.contact_*` snapshot) is exposed to a supplier only when `contact_shared_at IS NOT NULL` on that supplier's distribution. Submitting a proposal does not set it. Accepting a proposal sets it (`proposal_accepted`) in the same transaction as `supplier_proposals.status = accepted`, and the explicit "Share my contact" action sets it (`customer_shared`). Both actions are customer-only (policy), irreversible for that supplier, and recorded in `audit_logs` (`lead.contact_shared`). CHECK `(contact_shared_at IS NULL) = (contact_shared_via IS NULL)` (MySQL).
**UK** `(supplier_id, event_request_id)` [C/R] (never two leads for the same request). **Indexes** `(supplier_id, status, delivered_at)` (lead inbox, daily and monthly caps), `(event_request_id)`.
**Soft delete: no** (lifecycle is tracked by status). RESTRICT keeps lead history while credits or proposals reference it.

#### `supplier_proposals`: Phase 3
**Purpose.** Supplier response to a lead or an inquiry (§9.4).

| Column | Type | N | Default | Notes |
|---|---|:-:|---|---|
| std | | | | |
| ulid | CHAR(26) | no | — | UK |
| supplier_id | BIGINT UNSIGNED | no | — | FK→suppliers **RESTRICT** |
| lead_distribution_id | BIGINT UNSIGNED | yes | NULL | FK→lead_distributions **RESTRICT** |
| supplier_inquiry_id | BIGINT UNSIGNED | yes | NULL | FK→supplier_inquiries **RESTRICT** |
| event_request_id | BIGINT UNSIGNED | yes | NULL | FK→event_requests **RESTRICT**. Denormalized for the comparison view |
| created_by_user_id | BIGINT UNSIGNED | yes | NULL | FK→users **SET NULL** |
| title | VARCHAR(150) | no | — | |
| summary | TEXT | yes | NULL | |
| total_amount | DECIMAL(12,2) | no | 0.00 | Sum of items, recomputed on the server |
| valid_until | DATE | yes | NULL | |
| terms_note | TEXT | yes | NULL | |
| status | VARCHAR(32) | no | `'draft'` | `draft`, `sent`, `viewed`, `accepted`, `declined`, `expired`, `withdrawn` |
| sent_at, viewed_at, accepted_at, declined_at, withdrawn_at, expired_at | TIMESTAMP | yes | NULL | |
| decline_reason | VARCHAR(255) | yes | NULL | |
| deleted_at | TIMESTAMP | yes | NULL | |

**Indexes.** UK `ulid`, `(supplier_id, status)`, `(event_request_id, status)`, `(lead_distribution_id)`, `(supplier_inquiry_id)`.
**Constraints.** Exactly one of `lead_distribution_id` / `supplier_inquiry_id` is set. Because both FKs are RESTRICT (no referential action), this *may* be a MySQL CHECK `((lead_distribution_id IS NULL) <> (supplier_inquiry_id IS NULL))`, but it must be verified on the target MySQL version and is also enforced in the app. At most one non-withdrawn proposal per lead or inquiry per supplier (app, under a row lock on the lead or inquiry). Accepting a proposal is **not** a booking or a payment (§9.4). For a lead-based proposal, acceptance also sets the contact share on the matching `lead_distributions` row in the same transaction (§8.5). CHECK `total_amount >= 0`. **Soft delete: yes.**

#### `proposal_items`: Phase 3
Columns: std, `ulid` UK, `supplier_proposal_id` FK→supplier_proposals **CASCADE**, `supplier_category_id` FK→supplier_categories **RESTRICT** N, `description VARCHAR(500)`, `quantity DECIMAL(10,2) default 1.00`, `unit_price DECIMAL(12,2)`, `line_total DECIMAL(12,2)` (computed on the server = quantity × unit_price, rounded half-up to 2 dp), `sort_order INT UNSIGNED default 0`.
**Index** `(supplier_proposal_id, sort_order)`. **Constraints.** CHECK `quantity > 0`, `unit_price >= 0`, `line_total >= 0`. Items are editable only while the parent is `draft` (app). **Soft delete: no** (pure child rows).

### 6.9 Subscriptions, payments and lead credits

#### `subscription_plans`: Phase 1 catalogue (Free only) / paid plans Phase 4
**Purpose.** Admin-editable plans (§10.1). Prices are seed hypotheses (§2.3, OD-04).

| Column | Type | N | Default | Notes |
|---|---|:-:|---|---|
| std | | | | |
| code | VARCHAR(32) | no | — | UK (`free`, `pro`, `premium`) |
| name | VARCHAR(100) | no | — | |
| description | TEXT | yes | NULL | |
| price_monthly | DECIMAL(12,2) | no | 0.00 | |
| price_annual | DECIMAL(12,2) | yes | NULL | [TBD] OD-04 |
| is_default | TINYINT(1) | no | 0 | Fallback plan (Free) |
| default_lock | TINYINT UNSIGNED | yes | — | **Generated, STORED** `(CASE WHEN is_default = 1 THEN 1 END)`, UK. At most one default (MySQL only) |
| is_active | TINYINT(1) | no | 1 | |
| is_public | TINYINT(1) | no | 1 | Shown on the pricing page |
| sort_order | INT UNSIGNED | no | 0 | |

**Constraints.** CHECK prices ≥ 0. **Soft delete: no.** Plans are deactivated, never deleted (RESTRICT from subscriptions).

#### `subscription_features`: Phase 1
Columns: std, `feature_key VARCHAR(64)` **UK** (`portfolio.max_photos`, `service_areas.max`, `analytics.level`, `featured.eligible`, `leads.matching`), `name VARCHAR(100)`, `description VARCHAR(255) N`, `value_type VARCHAR(32)` (`integer`, `boolean`, `enum`), `allowed_values JSON N` (enum options; *JSON justified:* small option list used only for validation), `sort_order`. **Soft delete: no.**

#### `subscription_limits`: Phase 1
Columns: std, `subscription_plan_id` FK **CASCADE**, `subscription_feature_id` FK **RESTRICT**, `value VARCHAR(64)` (typed per `value_type`; the literal `unlimited` is allowed for integer features).
**UK** `(subscription_plan_id, subscription_feature_id)`. **Constraints (app).** The value is validated against the feature's `value_type` and `allowed_values`. Each change is audited and clears the entitlement cache. **Soft delete: no.**

#### `supplier_subscriptions`: Phase 4
**Purpose.** A supplier's paid plan periods. The default (Free) plan needs no row: `EntitlementService` falls back to `is_default` (§10.3).

| Column | Type | N | Default | Notes |
|---|---|:-:|---|---|
| std | | | | |
| ulid | CHAR(26) | no | — | UK |
| supplier_id | BIGINT UNSIGNED | no | — | FK→suppliers **RESTRICT** (billing history kept) |
| subscription_plan_id | BIGINT UNSIGNED | no | — | FK→subscription_plans **RESTRICT** |
| status | VARCHAR(32) | no | `'pending_payment'` | `pending_payment`, `active`, `past_due`, `cancelled`, `expired` |
| billing_interval | VARCHAR(32) | no | `'monthly'` | `monthly`, `annual` |
| price_amount | DECIMAL(12,2) | no | — | Price snapshot at purchase |
| started_at | TIMESTAMP | yes | NULL | |
| current_period_start, current_period_end | TIMESTAMP | yes | NULL | |
| grace_ends_at | TIMESTAMP | yes | NULL | `past_due` + grace days (setting) |
| cancel_at_period_end | TINYINT(1) | no | 0 | |
| cancelled_at, expired_at | TIMESTAMP | yes | NULL | |
| granted_by_user_id | BIGINT UNSIGNED | yes | NULL | FK→users **SET NULL** (admin comp or extension, audited) |
| current_lock | BIGINT UNSIGNED | yes | — | **Generated, STORED** `(CASE WHEN status IN ('active','past_due') THEN supplier_id END)`, **UK**. One current subscription per supplier (MySQL only) |

**Indexes.** UK `ulid`, UK `current_lock`, `(supplier_id, status)`, `(status, current_period_end)` (renewal and expiry jobs), `(status, grace_ends_at)`.
**Constraints.** The generated-column unique key is the DB backstop. The app performs plan changes in one transaction with a row lock on `suppliers` (old row → `cancelled`/`expired`, new row → `active`). MySQL forbids `CASCADE`/`SET NULL` actions on base columns of stored generated columns, which is one more reason `supplier_id` uses RESTRICT. **Soft delete: no** (financial history).

#### `subscription_payments`: Phase 4
**Purpose.** A payment owed or made for a subscription period, including manual GCash or bank confirmation (OD-06 default).

| Column | Type | N | Default | Notes |
|---|---|:-:|---|---|
| std | | | | |
| ulid | CHAR(26) | no | — | UK |
| supplier_subscription_id | BIGINT UNSIGNED | yes | NULL | FK→supplier_subscriptions **RESTRICT** (NULL for one-off purchases such as featured or credits) |
| supplier_id | BIGINT UNSIGNED | no | — | FK→suppliers **RESTRICT** |
| purpose | VARCHAR(32) | no | `'subscription'` | `subscription`, `featured_placement`, `lead_credits` |
| amount | DECIMAL(12,2) | no | — | |
| status | VARCHAR(32) | no | `'pending'` | `pending`, `confirmed`, `failed`, `refunded`, `partially_refunded`, `void` |
| method | VARCHAR(32) | no | — | `gcash_manual`, `bank_transfer_manual`, `gateway` |
| payer_reference | VARCHAR(100) | yes | NULL | Reference number supplied by the supplier |
| proof_media_asset_id | BIGINT UNSIGNED | yes | NULL | FK→media_assets **SET NULL** (private) |
| period_start, period_end | DATE | yes | NULL | |
| confirmed_by_user_id | BIGINT UNSIGNED | yes | NULL | FK→users **SET NULL** |
| confirmed_at | TIMESTAMP | yes | NULL | |
| refunded_amount | DECIMAL(12,2) | no | 0.00 | |
| refund_reason | VARCHAR(255) | yes | NULL | |
| idempotency_key | VARCHAR(64) | no | — | **UK**. Client- or server-generated per checkout attempt |
| notes | TEXT | yes | NULL | Admin only |

**Indexes.** UK `ulid`, UK `idempotency_key`, `(supplier_id, created_at)`, `(status, created_at)`, `(method, payer_reference)` (duplicate-reference check; not unique because references from different banks can collide).
**Constraints.** CHECK `amount > 0`, `refunded_amount BETWEEN 0 AND amount`. Confirmation and refunds are audited (§10.4). **Soft delete: no.** Retention follows BIR requirements [TBD, legal review].

#### `payment_transactions`: Phase 4
**Purpose.** Append-only ledger of money movements per payment (charge, refund, adjustment), for manual or gateway providers.
Columns: std, `ulid` UK, `subscription_payment_id` FK→subscription_payments **RESTRICT**, `transaction_type VARCHAR(32)` (`charge`, `refund`, `adjustment`), `provider VARCHAR(32)` (`manual`, gateway TBD per OD-06), `provider_reference VARCHAR(191) N`, `amount DECIMAL(12,2)` (positive; the direction comes from the type), `status VARCHAR(32)` (`pending`, `succeeded`, `failed`), `occurred_at TIMESTAMP`, `created_by_user_id` FK→users **SET NULL** N, `idempotency_key VARCHAR(64)` **UK**, `provider_payload JSON N` (*JSON justified:* raw gateway or webhook payload kept for reconciliation, **redacted** of card or wallet details).
**UK** `(provider, provider_reference)` (several NULLs allowed for manual rows), UK `idempotency_key`. **Index** `(subscription_payment_id, occurred_at)`. **Constraints.** CHECK `amount > 0`. Rows are never updated after `succeeded`/`failed` (app). **Soft delete: no.**

#### `featured_placements`: Phase 4 [R] (M28, OD-07)
**Purpose.** Labeled paid placement windows. They **never** affect organic ranking (§2.2, §7.4).
Columns: std, `ulid` UK, `supplier_id` FK **RESTRICT**, `slot VARCHAR(32)` (positions TBD by OD-07), `supplier_category_id` FK **RESTRICT** N, `location_id` FK **RESTRICT** N, `starts_at TIMESTAMP`, `ends_at TIMESTAMP`, `label VARCHAR(32) default 'Featured'` (`Featured` or `Sponsored`), `subscription_payment_id` FK **RESTRICT** N, `created_by_user_id` FK **SET NULL** N.
**Indexes.** `(slot, starts_at, ends_at)`, `(supplier_id)`. **Constraints.** CHECK `ends_at > starts_at`. Overlap rules per slot are enforced in the app. **Soft delete: no.** Rows are history.

#### `lead_credit_wallets`: Phase 4, **only if validated** [C]
Columns: std, `supplier_id` FK→suppliers **RESTRICT** **UK**, `balance INT` default 0, `lifetime_credited INT UNSIGNED` default 0, `lifetime_debited INT UNSIGNED` default 0.
**Constraints.** CHECK `balance >= 0`. Balance changes happen **only** together with a `lead_credit_transactions` insert, in the same transaction, under `SELECT … FOR UPDATE` on the wallet row. **Soft delete: no.**

#### `lead_credit_transactions`: Phase 4, **only if validated** [C]
**Purpose.** Append-only credit ledger (§9.6).

| Column | Type | N | Default | Notes |
|---|---|:-:|---|---|
| id | BIGINT UNSIGNED AI | no | — | PK |
| ulid | CHAR(26) | no | — | UK |
| lead_credit_wallet_id | BIGINT UNSIGNED | no | — | FK **RESTRICT** |
| supplier_id | BIGINT UNSIGNED | no | — | FK→suppliers **RESTRICT** (denormalized for the unique key) |
| lead_distribution_id | BIGINT UNSIGNED | yes | NULL | FK→lead_distributions **RESTRICT** |
| transaction_type | VARCHAR(32) | no | — | `purchase`, `deduction`, `refund`, `adjustment`, `expiry` |
| credits | INT | no | — | Signed: + credit, − debit |
| balance_after | INT | no | — | |
| reason | VARCHAR(255) | yes | NULL | Required for `refund` / `adjustment` |
| reverses_transaction_id | BIGINT UNSIGNED | yes | NULL | FK→lead_credit_transactions **RESTRICT** (refund → original deduction) |
| subscription_payment_id | BIGINT UNSIGNED | yes | NULL | FK **RESTRICT** (credit purchase) |
| created_by_user_id | BIGINT UNSIGNED | yes | NULL | FK→users **SET NULL** |
| idempotency_key | VARCHAR(64) | no | — | UK |
| created_at | TIMESTAMP | no | CURRENT_TIMESTAMP | No `updated_at`: immutable |

**UK** `(supplier_id, lead_distribution_id, transaction_type)` [C] (§9.6. MySQL allows several NULL `lead_distribution_id` rows, so purchases and adjustments are not blocked), UK `idempotency_key`, UK `reverses_transaction_id` (one refund per deduction). **Index** `(lead_credit_wallet_id, created_at)`.
**Constraints.** CHECK `credits <> 0`, CHECK `balance_after >= 0`. **Soft delete: no** (ledger; never updated or deleted).

### 6.10 Trust and reputation (Phase 5, OD-14)

> Reviews are **Phase 5** and depend on OD-14 (eligibility rules). Nothing here is built before that. Ratings and reviews are **never fabricated**, and review structured data is emitted only from real published reviews.

#### `supplier_reviews`: Phase 5
| Column | Type | N | Default | Notes |
|---|---|:-:|---|---|
| std | | | | |
| ulid | CHAR(26) | no | — | UK |
| supplier_id | BIGINT UNSIGNED | no | — | FK→suppliers **RESTRICT** |
| reviewer_user_id | BIGINT UNSIGNED | yes | NULL | FK→users **SET NULL** (an account purge keeps an anonymous review, or the review is removed; [TBD] legal) |
| supplier_proposal_id | BIGINT UNSIGNED | yes | NULL | FK **SET NULL**. Eligibility basis, candidate per OD-14 |
| supplier_inquiry_id | BIGINT UNSIGNED | yes | NULL | FK **SET NULL**. Eligibility basis, candidate per OD-14 |
| rating | TINYINT UNSIGNED | no | — | 1–5 |
| title | VARCHAR(150) | yes | NULL | |
| body | TEXT | no | — | |
| status | VARCHAR(32) | no | `'pending_moderation'` | `pending_moderation`, `published`, `hidden`, `removed` |
| published_at | TIMESTAMP | yes | NULL | |
| moderated_by_user_id | BIGINT UNSIGNED | yes | NULL | FK→users **SET NULL** |
| moderation_reason | VARCHAR(255) | yes | NULL | |
| deleted_at | TIMESTAMP | yes | NULL | |

**Indexes.** UK `ulid`, `(supplier_id, status, published_at)`, `(reviewer_user_id)`. **Constraints.** CHECK `rating BETWEEN 1 AND 5`. Eligibility and one review per eligible interaction are enforced in the app, and the DB unique key is **[TBD] until OD-14** (candidate: UK `(reviewer_user_id, supplier_id)`). **Soft delete: yes.**

#### `review_responses`: Phase 5
Columns: std, `ulid` UK, `supplier_review_id` FK→supplier_reviews **CASCADE** **UK** (one response per review), `supplier_id` FK **RESTRICT**, `responder_user_id` FK→users **SET NULL** N, `body TEXT`, `status VARCHAR(32) default 'published'` (`published`, `hidden`, `removed`), `deleted_at`. **Soft delete: yes.**

#### `review_reports`: folded into `content_reports` [R]
Recommendation: review reports are `content_reports` rows with `target_type = 'supplier_review'`. If the owner prefers a dedicated table, its shape is: std, `supplier_review_id` FK **CASCADE**, `reporter_user_id` FK **SET NULL**, `reason VARCHAR(32)`, `details TEXT N`, `status VARCHAR(32)`, `resolved_by_user_id` FK **SET NULL**, `resolved_at`, UK `(supplier_review_id, reporter_user_id)`.

### 6.11 Analytics and administration

#### `supplier_impressions`: Phase 3 (see §13 note on earlier capture)
**Purpose.** Raw visibility events: search-result impressions and profile views (M25, "Most viewed").
Columns: `id`, `supplier_id` FK→suppliers **CASCADE**, `impression_type VARCHAR(32)` (`search_result`, `category_page`, `location_page`, `profile_view`), `session_hash CHAR(64)` (HMAC of a first-party anonymous session ID, used for de-duplication), `occurred_at TIMESTAMP`. There is no `user_id`, no raw IP and no query text [R].
**Indexes.** `(supplier_id, impression_type, occurred_at)`, `(occurred_at)` (pruning). **Retention.** Raw rows are deleted after **90 days** (§14.2), after `supplier_stats_daily` rollup. **Soft delete: no.** High-volume inserts are written through the queue [R].

#### `supplier_contact_clicks`: Phase 3
Columns: `id`, `supplier_id` FK **CASCADE**, `channel VARCHAR(32)` (`phone`, `email`, `facebook`, `instagram`, `tiktok`, `website`), `session_hash CHAR(64)`, `occurred_at TIMESTAMP`.
**Index** `(supplier_id, channel, occurred_at)`. **Retention** 90 days raw, then rollups only. **Soft delete: no.**

#### `supplier_stats_daily`: Phase 3 [R]
**Purpose.** Rollups kept after raw events expire (§14.2), and the source for `suppliers.views_30d` and supplier dashboards.
Columns: std, `supplier_id` FK **CASCADE**, `stat_date DATE`, `search_impressions INT UNSIGNED`, `profile_views INT UNSIGNED`, `unique_profile_views INT UNSIGNED`, `contact_clicks INT UNSIGNED`, `inquiries INT UNSIGNED`, `leads_received INT UNSIGNED`, `proposals_sent INT UNSIGNED` (all default 0).
**UK** `(supplier_id, stat_date)`. **Soft delete: no.** These are aggregates only, with no personal data.

#### `notifications`: Phase 1 (Laravel standard shape)
Columns: `id CHAR(36) PK` (UUID), `type VARCHAR(255)`, `notifiable_type VARCHAR(255)` + `notifiable_id BIGINT UNSIGNED` (`morphs`, composite index), `data TEXT` (JSON-encoded by Laravel), `read_at TIMESTAMP N`, timestamps. Generated by `php artisan make:notifications-table`.
**Polymorphic, so there is no FK** (documented exception). The account purge deletes a user's notifications. **Privacy:** `data` holds **IDs and display-safe summaries only** (e.g. supplier name, inquiry ULID), never customer contact details. **Retention** [R]: read notifications are pruned after 90 days. **Soft delete: no.**

#### `audit_logs`: Phase 1
**Purpose.** Who did what, when, to what, and why (§13, FR-11).

| Column | Type | N | Default | Notes |
|---|---|:-:|---|---|
| id | BIGINT UNSIGNED AI | no | — | PK |
| actor_user_id | BIGINT UNSIGNED | yes | NULL | FK→users **SET NULL** (log outlives the account) |
| actor_role | VARCHAR(32) | yes | NULL | Snapshot (`admin`, `super_admin`, `supplier`, `system`) |
| action | VARCHAR(64) | no | — | e.g. `supplier.verification.approved`, `plan.limit.updated`, `data.exported` |
| auditable_type | VARCHAR(100) | yes | NULL | Polymorphic target. **No FK by design**: the log must outlive the target |
| auditable_id | BIGINT UNSIGNED | yes | NULL | |
| reason | TEXT | yes | NULL | Required for admin decisions (app) |
| changes | JSON | yes | NULL | `{before:{…}, after:{…}}` **redacted** of secrets and personal contact data. *JSON justified:* heterogeneous audit snapshot |
| ip_hash | CHAR(64) | yes | NULL | |
| user_agent | VARCHAR(255) | yes | NULL | Truncated |
| request_id | VARCHAR(64) | yes | NULL | `X-Request-Id` |
| created_at | TIMESTAMP | no | CURRENT_TIMESTAMP | Append-only, no `updated_at` |

**Indexes.** `(auditable_type, auditable_id, created_at)`, `(actor_user_id, created_at)`, `(action, created_at)`.
**Constraints (app).** Insert-only. No update or delete routes, and [R] the production DB user for the app has no `UPDATE`/`DELETE` grants on this table (`database/production/app-user-grants.sql`). **Soft delete: no.** **Retention [TBD]** (legal review, OD-11).

#### `content_reports`: Phase 1 (targets added per phase)
**Purpose.** Report-and-takedown queue (stolen images, impersonation, abusive messages, reviews).

| Column | Type | N | Default | Notes |
|---|---|:-:|---|---|
| std | | | | |
| ulid | CHAR(26) | no | — | UK |
| target_type | VARCHAR(32) | no | — | `supplier`, `portfolio_item`, `inquiry_message` (Phase 2), `supplier_review` (Phase 5) |
| supplier_id | BIGINT UNSIGNED | yes | NULL | FK **CASCADE**. Set for every target that belongs to a supplier (filtering) |
| portfolio_item_id | BIGINT UNSIGNED | yes | NULL | FK **CASCADE** |
| inquiry_message_id | BIGINT UNSIGNED | yes | NULL | FK **CASCADE**. Column added in Phase 2 |
| supplier_review_id | BIGINT UNSIGNED | yes | NULL | FK **CASCADE**. Column added in Phase 5 |
| reporter_user_id | BIGINT UNSIGNED | yes | NULL | FK→users **SET NULL** |
| reporter_email | VARCHAR(255) | yes | NULL | Guest reporter (optional). Personal |
| reason | VARCHAR(32) | no | — | `copyright`, `impersonation`, `inappropriate`, `spam`, `fraud`, `other` |
| details | TEXT | yes | NULL | |
| status | VARCHAR(32) | no | `'open'` | `open`, `in_review`, `actioned`, `dismissed` |
| resolved_by_user_id | BIGINT UNSIGNED | yes | NULL | FK→users **SET NULL** |
| resolved_at | TIMESTAMP | yes | NULL | |
| resolution_note | TEXT | yes | NULL | |
| reporter_ip_hash | CHAR(64) | yes | NULL | Abuse rate-limiting |

**Indexes.** UK `ulid`, `(status, created_at)`, `(supplier_id, status)`, `(portfolio_item_id)`.
**Constraints (app).** The FK column that matches `target_type` must be set and the other target FKs NULL. This is not a MySQL CHECK because of the CASCADE actions on those columns. Rate-limited per reporter. Explicit nullable FKs are used instead of a polymorphic morph so every target keeps a declared FK (§2). **Soft delete: no.** Resolved reports are retained for [TBD] (OD-11).

---

### 6.12 Event planner (WP-6.1, ADR-0008, implemented)

Migration `2026_12_25_200000_create_event_planner_tables`. The columns are in the migration; this table gives purpose, rules and what happens on delete.

| Table | Purpose | Unique | Notes |
|---|---|---|---|
| `event_plans` | One private plan | `ulid`; `(owner_user_id, request_key)` | Soft delete, erased after 30 days (`retention:purge`). `request_key` makes create and copy idempotent. `source_*` keeps where a copy came from; `source_creator_id` is never shown and only finds the creator names to erase. Budget `DECIMAL(12,2)`, currency `PHP` |
| `event_plan_members` | Editors, viewers and open invites; the owner is not a row | `ulid`; `token_hash`; `(plan, user)`; `(plan, email)` | Only the SHA-256 of an invite link is stored. Unused invites are erased 30 days after they end |
| `event_plan_tasks` | Checklist | `ulid` | `days_before` is set while the date follows the event date; choosing a date clears it |
| `event_plan_budget_items` | Budget lines | `ulid` | Planned and actual amounts, payment status, quote notes; CHECK: not negative |
| `event_plan_milestones` | Timeline | `ulid` | `kind`: `milestone`, `supplier_deadline`, `payment`, `follow_up`. `is_confirmed = 0` is an estimated date |
| `event_plan_suppliers` | Suppliers a plan considers | `ulid`; `(plan, supplier)` | A reference, never a copy of the supplier. `status` is the planners' note; `selected` is not a booking |
| `event_plan_inspirations` | Photos and ideas | `ulid`; `(plan, photo)` | References `portfolio_items`; the picture is not copied. Cascades when the photo is deleted |
| `event_plan_activities` | What changed, for the people in the plan | — | No amounts or notes. The user is cleared when the account is purged |
| `event_plan_templates` | The public side of one plan | `ulid`; `slug`; `event_plan_id` | Listing columns are copied from the live version. `live_version_id` has no foreign key (it would be circular) |
| `event_plan_template_versions` | Fixed snapshots and their review | `(template, version)` | `consented_at` records the owner's agreement; `reviewed_by_user_id`, `review_reason` the decision |
| `event_plan_template_views` | One view per visitor, plan and day | `(template, visitor_hash)` | Keyed daily hash, pruned after 2 days |
| `event_plan_template_daily_views` | Views per day for the report | `(template, day)` | — |
| `event_plan_run_sheet_items` | Program of the event day (WP-6.3) | `ulid` | Times without a date; `is_next_day` for what happens after midnight |
| `event_plan_payments` | Payments people wrote down (WP-6.3) | `ulid` | CHECK on the amount. Stays when its budget item is deleted |
| `event_plan_guests` | Private guest list (WP-6.4) | `ulid` | `seats` 1–50, `reply`, `attended_at`. No phone or email column on purpose |
| `event_plan_documents` | Private files (WP-6.5) | `ulid` | The file is on the private disk under a random path. `forceDeleted` of the plan erases its folder |
| `event_plan_starters` | Starter lists an admin changed (WP-6.7) | `event_type_id` | JSON. No row: the lists in `EventPlanStarter` are used |
| `proposal_portfolio_items` | Photos a supplier shows in a proposal (WP-6.6) | `(proposal, photo)` | References; read through `publicWork()`, so a photo taken down disappears |

Columns added by WP-6.2, 6.3 and 6.6: `event_plans.venue_name`, `is_budget_flexible`, `style`, `setting`, `colors`; `event_plan_tasks.priority`; `event_plan_budget_items.quoted_amount`; `event_requests.event_plan_id` (set null when the plan goes; suppliers never see it); `supplier_proposals.exclusions`, `availability`.

New columns: `content_reports.event_plan_template_id` (a fourth report target), `supplier_inquiries.event_plan_id` (which plan an inquiry was sent from; suppliers never see it), `users.plan_publishing_suspended_at`.

---

## 7. Business invariants and how they are enforced

| # | Invariant | DB constraint | Transaction / lock | Policy / app |
|---|---|---|---|---|
| I-01 | A supplier is public only if `published`, not soft-deleted, not suspended, with ≥ 1 active category and ≥ 1 service area (§7.2) | — | — | `Supplier::scopePubliclyEligible()` used by **every** public query, sitemap and ranking. API leakage tests (NFR-07) |
| I-02 | The *Verified* badge only reflects the latest decision (§4.4) | — | Decision + `suppliers.verification_status` update in one transaction | Verification service. Audited |
| I-03 | Portfolio photo count ≤ entitlement `portfolio.max_photos`, also under concurrent uploads (FR-04, §15) | — | `DB::transaction` + `SELECT … FROM suppliers WHERE id=? FOR UPDATE`, then count non-deleted `image` items, then insert | `EntitlementService`. [R] The limit counts **all non-deleted image items**, including hidden ones, so `hidden_by_plan` cannot be used to bypass it. [TBD] owner confirmation |
| I-04 | Downgrade never deletes content (§10.4) | — | Single transaction marks excess items `hidden_by_plan` (highest `sort_order` first) | Restored on upgrade |
| I-05 | Service areas ≤ `service_areas.max` | — | Supplier row lock | Entitlements |
| I-06 | One lead per (supplier, request) (§8.3 #7) | **UK `lead_distributions(supplier_id, event_request_id)`** | Matching job in a transaction; `Cache::lock("match:{request}")` serializes runs | Idempotent upserts on `lead_matches` UK |
| I-07 | At most N suppliers per requested category (§8.4) | — | Same matching transaction | `platform_settings.lead_max_suppliers_per_category` |
| I-08 | Supplier sees an event-request customer's contact only after the customer accepts that supplier's proposal or chooses "Share my contact". A submitted proposal alone reveals nothing (§8.5, v2.0.2) | CHECK pairing `contact_shared_at` / `contact_shared_via` | Accept-proposal + share in one transaction | API Resource gating on `lead_distributions.contact_shared_at`. Customer-only policy. Leakage tests. (Direct inquiries are different: the customer sends their own contact to the supplier by submitting the inquiry, §9.1) |
| I-09 | Consent is stored with timestamp and wording version (§14.3 [C]) | FK `consent_text_id` RESTRICT, `consent_given_at NOT NULL` on inquiries | — | `consent_texts` rows immutable. Distribution blocked when `consent_withdrawn_at` is set |
| I-10 | No duplicate paid credit deduction (§9.6 [C]) | **UK `lead_credit_transactions(supplier_id, lead_distribution_id, transaction_type)`** + UK `idempotency_key` | `SELECT … FOR UPDATE` on `lead_credit_wallets`; insert ledger row + update balance together | Cost shown before confirmation |
| I-11 | Invalid, duplicate or spam leads are refunded (§9.6) | UK `reverses_transaction_id` (one refund per deduction) | Same wallet lock | Triggered by `lead_distributions.status = invalidated` |
| I-12 | Credit balance never negative | CHECK `balance >= 0`, `balance_after >= 0` | Wallet lock | — |
| I-13 | One current (`active`/`past_due`) subscription per supplier | **Generated `current_lock` + UK** (MySQL) | Plan-change transaction with a supplier row lock | `EntitlementService` cache invalidation |
| I-14 | Exactly one default plan | Generated `default_lock` + UK (MySQL) | — | Admin UI |
| I-15 | Payments are not double-recorded | UK `idempotency_key` (payments and transactions), UK `(provider, provider_reference)` | — | Duplicate manual reference warning |
| I-16 | Exactly one owner per supplier | — | Supplier row lock | Membership service |
| I-17 | Proposal targets exactly one lead or inquiry | Optional CHECK (RESTRICT FKs; verify on the target version) | — | Form Request + model guard |
| I-18 | Review eligibility (OD-14) | **[TBD]** | — | **[TBD]**. No reviews before Phase 5 |
| I-19 | No government ID data (§14.3, OD-02) | — | — | Evidence-type enum excludes ID types. UI warning. Admin rejects and purges any ID upload |
| I-20 | Paid placement never changes organic rank (§2.2) | Separate table `featured_placements`; no rank columns touched | — | Ranking query has no plan or featured input (unit test) |
| I-21 | Slugs are unique and redirects are honored (FR-02) | UK `suppliers.slug`, UK `supplier_slug_redirects.old_slug` | Slug change + redirect insert in one transaction | Cross-table uniqueness check (app) |

**MySQL CHECK caveat.** MySQL 8.0.16+ enforces `CHECK`, but it prohibits CHECK constraints on columns used in FK referential actions (`CASCADE`, `SET NULL`). It also restricts referential actions on base columns of stored generated columns. That is why "exactly one of" rules on FK columns live in the app, and why `supplier_subscriptions.supplier_id` is RESTRICT. Laravel's schema builder has no portable CHECK helper, so CHECKs are added with guarded raw `ALTER TABLE … ADD CONSTRAINT … CHECK (…)` statements in MySQL-only branches.

---

## 8. Privacy notes (RA 10173; blueprint §14)

General rules: customer contact details and event details are **never public** [C]. API Resources whitelist fields, so no model is serialized directly (§12). Admin reads of private data are audited. Data-subject export and deletion cover every row listed here.

| Table | Personal data columns | Retention (§14.2; legal review TBD, OD-11) | Must never appear in public API resources |
|---|---|---|---|
| `users` | name, email, two-factor secrets, last_login_at | Account lifetime + 30 days after a deletion request, then purge or anonymize | Everything except a display name where a feature explicitly needs one |
| `user_profiles` | mobile_number, avatar | As `users` | mobile_number |
| `customer_profiles` | default location, contact preference | As `users` | All |
| `password_reset_tokens` | email | Token expiry, then pruned | All |
| `sessions` | raw IP, user agent | Session lifetime (well under 30 days) | All |
| `personal_access_tokens` | token hash, last use | Until revoked or expired | All |
| `suppliers` | public_email, public_phone, address_line (sole proprietors are natural persons) | Account lifetime. Billing-linked rows per BIR [TBD] | `status_reason`, `created_by_user_id`, internal scores other than those used for display; `address_line` unless `show_address` |
| `supplier_users` | link between a person and a business | Membership lifetime | All (owner identity is private) |
| `supplier_verifications` / `supplier_verification_evidence` | evidence notes, links, files | **Evidence deleted 90 days after the decision** unless disputed. Decision record kept | All. The public API sees only `verification_status` = verified, as the badge |
| `media_assets` | images may show attendees. EXIF/GPS is **stripped** before publication | Until deleted by the supplier, then purged after 7 days [R]. Evidence and payment proofs follow their parent | `path` of originals, private collections, checksums |
| `portfolio_items` | captions may name people | Until deleted | `moderation_status` detail, `rights_attested_at` |
| `favorites` | a customer's interest in a supplier | As `users` | All (aggregate counts at most) |
| `event_requests` | contact_name, contact_email, contact_mobile, venue_note, notes, event details | **12 months after `event_date`, then anonymized** (contact columns nulled, notes cleared; date, location and category kept for analytics) | All. Matched suppliers get the §8.5 subset through a dedicated, policy-checked resource |
| `event_request_services` | requirements (linked to the request) | As the parent | Public: all |
| `supplier_inquiries` | contact_name, contact_email, contact_mobile, message, event details, ip_hash | [R] 12 months after `event_date` (or after `created_at` when there is no date), then anonymized [TBD legal] | All. Only the addressed supplier and the customer see it |
| `inquiry_messages` | message body | As the parent inquiry | All |
| `lead_matches` / `lead_distributions` | indirectly linked to the request | As the parent request | All |
| `supplier_proposals` / `proposal_items` | business data. May include customer context in text | As the request or inquiry. Accepted proposals [TBD] | All (parties only) |
| `subscription_payments` / `payment_transactions` | payer_reference, proof image, provider payload (redacted) | Per BIR record-keeping requirements [TBD duration, legal review] | All |
| `lead_credit_*` | none directly (supplier business) | Per BIR if purchased | All |
| `supplier_reviews` / `review_responses` | reviewer identity, free text | Until removed. Reviewer purge: [TBD] | `reviewer_user_id`, moderation fields. A public display name only per OD-14 rules |
| `content_reports` | reporter_email, reporter_ip_hash, details | [TBD] (OD-11) | All |
| `supplier_impressions`, `supplier_contact_clicks` | session_hash (pseudonymous) | **Raw 90 days**, then rollups only | All |
| `notifications` | IDs and safe summaries only | Read rows: 90 days [R] | n/a (own notifications only) |
| `audit_logs` | actor, ip_hash, user agent, redacted diffs | [TBD] (OD-11) | All (admin only) |
| `failed_jobs` | serialized payloads may contain IDs | 30 days [R] | All |

**Hashing.** `*_hash` columns use HMAC-SHA256 with a dedicated secret (`ANALYTICS_HASH_KEY`) [R]. Rotating the secret breaks de-duplication continuity, which is acceptable.
**Anonymization jobs** run on the scheduler (daily) and are covered by tests. Each run writes an `audit_logs` entry (`retention.anonymized`, with counts only).

---

## 9. Seed and reference-data plan

All seed values are **hypotheses** until the owner approves them. Production seeding runs only reference seeders (never demo data), through idempotent `updateOrCreate` keyed on `slug`, `code` or `psgc_code`.

| Seeder | Content | Source / status |
|---|---|---|
| `RoleSeeder` | `customer`, `supplier`, `admin`, `super_admin` + permissions | §3.1. Permission list from `USER_ROLES_PERMISSIONS.md` [TBD] |
| `SupplierCategorySeeder` | Photography, Videography, Catering, Venues, Event Styling & Florists, Event Coordinators, Hair & Makeup, Sounds & Lights, Hosts & Entertainment, Cakes & Desserts | §1.5 [R]. Admin-editable afterwards |
| `EventTypeSeeder` | Wedding, Birthday, Debut, Christening, Anniversary, Graduation, Corporate, Other | §1.5 |
| `LocationSeeder` | **Negros Island provinces only [C]:** the region row(s) containing them, **Negros Occidental** and **Negros Oriental**, and all their cities and municipalities. Barangays are **not** seeded initially [R] (not needed for matching; avoids precise-location data). **Kabankalan City is the only `is_active = 1` city at launch.** Other Negros rows are seeded inactive and activated by an admin when the validation gate (§20.4) is met. | **Philippine Standard Geographic Code (PSGC)** published by the Philippine Statistics Authority. The **dataset release and the data steward are [TBD]**. The seeder reads a versioned CSV committed to the repository (`database/seeders/data/psgc-negros-<release>.csv`) and records `psgc_release`. No codes are hand-typed. **No nationwide seeding.** The schema stays generic, but rows outside Negros are not planned. Note: the regional grouping of Negros provinces has changed in recent law (creation of the Negros Island Region), so the region row must come from the PSGC release in use, not from assumptions. |
| `ConsentTextSeeder` | Draft v1 wording for `inquiry.share_with_supplier`, `event_request.share_with_matched_suppliers`, `account.terms_privacy` | Drafts only. **Legal review required before real users** (OD-11) |
| `PlatformSettingSeeder` | `lead_max_suppliers_per_category=5`, `lead_budget_tolerance=1.20`, `matching_require_verified=true`, `subscription_grace_days=7` | §8.3, §8.4, §10.4 defaults. OD-15 |
| `SubscriptionCatalogueSeeder` (Phase 1) | Feature catalogue per §10.2, plus **only the Free plan** (₱0, `is_default = 1`) with its limits (`portfolio.max_photos` = 6, `service_areas.max` = 3, …) | Blueprint v2.0.2. §2.3 and §10.2 seeds (OD-05) |
| `PaidPlanSeeder` (Phase 4) | Pro ₱299 a month or ₱2,990 a year, with its limits | Owner prices (WP-4.10). The live values are in the database |
| Super-admin | **Not a seeder.** An artisan command (`app:create-super-admin`) prompts for credentials. No default passwords in the repository | §3.1 |
| Demo data (local/staging only) | Clearly fictitious suppliers via factories, flagged `APP_ENV != production` guard | Never real businesses; never shipped to production. No fabricated reviews or ratings |

---

## 10. Indexing and query notes for search (§7)

1. **Keyword search.** Since 2026-12-23 the app searches with `LIKE` and the taxonomy tables (`App\Support\Discovery\SearchIntent`); the FULLTEXT indexes below exist but are unused. Original design: InnoDB `FULLTEXT suppliers_search_ft(name, tagline, description)` and `supplier_services_search_ft(name, description)`, queried in `NATURAL LANGUAGE MODE`. `MATCH()` must list exactly the indexed column set. Combine the results as `GREATEST(supplier_score, max_service_score)` through a derived table or `EXISTS` subquery on services. For queries shorter than `innodb_ft_min_token_size` (default 3) or single-token prefixes, fall back to `name LIKE 'prefix%'` (uses the `(name)` B-tree index). Never use a leading `%`. The default InnoDB stopword list is English. Filipino and Hiligaynon words are tokenized by whitespace correctly, and the stopword list can be tuned later [R].
2. **Eligibility first.** Every search starts from the composite `(status, deleted_at, verification_status)` index and the eligibility scope (I-01).
3. **Location filter.** Resolve the slug to `locations.id` and `province_id`, then use `EXISTS (SELECT 1 FROM supplier_service_areas ssa WHERE ssa.supplier_id = s.id AND ssa.location_id IN (:city_id, :province_id))`, supported by the `(location_id, supplier_id)` index.
4. **Category and event type.** `EXISTS` on `supplier_category_assignments (supplier_category_id, supplier_id)` and `supplier_event_types (event_type_id, supplier_id)`.
5. **Budget.** `EXISTS` on active packages with `price_from <= :max` (`(supplier_category_id, price_from)` index). Suppliers with no priced package are kept and ordered after priced matches with `ORDER BY (min_package_price IS NULL)`.
6. **Availability.** `NOT EXISTS` on `supplier_availability_dates (availability_date, status, supplier_id)`. "No data" means unknown, which is displayed honestly.
7. **Ranking (§7.4).** BR-091 and BR-098, in `App\Support\Discovery\SearchQuery` (WP-9.8). It ends with `suppliers.id`, so pagination is stable. "Most viewed" uses `views_30d`, "Newest" uses `published_at`, and "Price" uses `min_package_price`. **No plan, subscription or featured column appears in the organic ORDER BY** (I-20).
8. **Pagination.** Offset pagination with `per_page` ≤ 50 (NFR-08). The `meta.total` count reuses the same filtered query without ORDER BY. Cursor pagination is reserved for future large feeds.
9. **N+1.** Eager-load the cover image, primary category and base location for result cards (`Model::shouldBeStrict()` in dev and tests, NFR-09).
10. **Testing.** FULLTEXT and locking behavior is verified in the optional MySQL CI job (§17). SQLite tests use the `LIKE` fallback path.
11. **Scale note.** At the expected pilot volume (Kabankalan, then Negros: thousands of suppliers at most) MySQL FULLTEXT is sufficient. No external search engine is used (§7.3 [C]).

---

## 11. Migration order per phase, and rollback

### 11.1 Order
FK dependencies dictate order. Circular references (supplier ↔ media asset, album ↔ cover item, user profile → media asset) are resolved by creating the table first and **adding the FK in a later migration**.

| Phase | Migrations, in order |
|---|---|
| **0** (done) | `create_users_table`, `create_cache_table`, `create_jobs_table`, `create_personal_access_tokens_table` |
| **1** | 1 `alter_users_add_ulid_status_2fa_softdeletes` · 2 `create_permission_tables` (Spatie, if approved) · 3 `create_locations_table` · 4 `create_supplier_categories_table` · 5 `create_event_types_table` · 6 `create_consent_texts_table` · 7 `create_platform_settings_table` · 8 `create_subscription_catalogue_tables` (plans, features, limits; Free plan seeded) · 9 `create_suppliers_table` (without media FKs) · 10 `create_supplier_slug_redirects_table` · 11 `create_supplier_users_table` · 12 `create_supplier_category_assignments_table` · 13 `create_supplier_event_types_table` · 14 `create_supplier_service_areas_table` · 15 `create_supplier_services_table` · 16 `create_supplier_packages_table` · 17 `create_media_assets_table` · 18 `create_user_profiles_table` · 19 `add_media_fks_to_suppliers_table` · 20 `create_supplier_verifications_table` · 21 `create_supplier_verification_evidence_table` · 22 `create_portfolio_albums_table` · 23 `create_portfolio_items_table` · 24 `add_cover_item_fk_to_portfolio_albums_table` · 25 `create_supplier_inquiries_table` · 26 `create_notifications_table` · 27 `create_audit_logs_table` · 28 `create_content_reports_table` · 29 `add_fulltext_indexes` (MySQL only); 30 `add_ulid_to_supplier_verification_evidence` (WP-1.7 additive migration) |
| **2** | `create_customer_profiles_table` · `create_favorites_table` · `create_event_requests_table` · `create_event_request_services_table` · `add_customer_user_id_to_supplier_inquiries_table` · `create_inquiry_messages_table` · `add_inquiry_message_id_to_content_reports_table` |
| **3** | `create_supplier_availability_dates_table` · `create_lead_distributions_table` · `create_lead_matches_table` · `create_supplier_proposals_table` · `create_proposal_items_table` · `create_supplier_impressions_table` · `create_supplier_contact_clicks_table` · `create_supplier_stats_daily_table` |
| **4** | seed paid plans (data, not schema) · `create_supplier_subscriptions_table` · `create_subscription_payments_table` · `create_payment_transactions_table` · `create_featured_placements_table` · *only if validated:* `create_lead_credit_wallets_table`, `create_lead_credit_transactions_table` |
| **5** | `create_supplier_reviews_table` · `create_review_responses_table` · `add_supplier_review_id_to_content_reports_table` |

### 11.2 Plan catalogue in Phase 1 (blueprint v2.0.2)
FR-04 (Phase 1) requires the portfolio limit to be enforced, and §10.1 forbids hard-coding plan values. Per blueprint v2.0.2, **only the catalogue** (`subscription_plans`, `subscription_features`, `subscription_limits`) is created in Phase 1, seeded with the Free plan only (`is_default = 1`), so `EntitlementService` reads limits from MySQL from day one. `supplier_subscriptions`, payments, featured placements and the paid plans (Pro, Premium) stay in Phase 4.

### 11.3 Rollback and safety
- **Production is forward-only.** A mistake is corrected with a new migration, not with `migrate:rollback`. `down()` methods are still written and tested for local and CI use.
- **Before every production migration:** take a fresh `mysqldump --single-transaction` backup (§17) and verify it, review `php artisan migrate --pretend` output in the work package, and run in a maintenance window if a table rebuild is expected.
- **Destructive changes need explicit owner approval.** This covers dropping a table or column, narrowing a type, and data rewrites. Use expand → migrate → contract across releases: add the new column, backfill with a queued job, switch reads, and drop the old column only in a later approved release.
- **Large-table changes** (analytics, audit) use `ALGORITHM=INPLACE` / `INSTANT` where MySQL allows it, and are avoided at peak.
- **Seeds** are idempotent and re-runnable. Reference data is never deleted by a seeder, only deactivated.
- **Tests** run `migrate:fresh` on SQLite (default) and on MySQL (optional CI job) so both paths stay valid.

---

## 12. Open questions [TBD]

| Ref | Question | Blocks |
|---|---|---|
| OD-02 | Approved 2026-12-19: flexible evidence that demonstrates a real, active business; admin manually reviews; no government ID | Implemented in WP-1.7 |
| OD-03 | Guest inquiries with contact verification? | `supplier_inquiries.contact_verified_at` usage |
| OD-04 / OD-05 | Final prices and feature matrix | Plan seeds |
| OD-06 | Payment gateway | `payment_transactions.provider` values, webhook payloads |
| OD-07 | Featured slots and labeling | `featured_placements.slot` |
| OD-09 | Object storage provider | `media_assets.disk` in production |
| OD-10 | Staff accounts | `supplier_users.role = staff` activation |
| OD-11 | DPO, legal review, retention periods for inquiries, audit logs, reports and billing | Retention jobs |
| OD-14 | Review eligibility | `supplier_reviews` unique key and eligibility FKs |
| OD-15 | Lead caps | `platform_settings` values |
| OD-19 | Order in which Negros cities and municipalities open after Kabankalan | Which `locations` rows are activated after launch |
| DB-01 | **Resolved 2026-12-19:** `spatie/laravel-permission` 8.6 installed (teams disabled) | — |
| DB-03 | **Approved with Phase 0 (2026-12-19):** hidden items count toward the photo limit (I-03). Implemented in WP-1.6 | — |
| DB-04 [new] | Capture raw analytics (impressions, contact clicks) from Phase 1 so "Most viewed" (§7.4) has data, vs Phase 3 per M25 | Analytics migrations |
| DB-05 [new] | PSGC dataset release and data steward for Negros locations. The importer exists (`php artisan locations:import-psgc`); the owner must supply the official file (KNOWN_ISSUES KI-008) | `LocationSeeder` |
| DB-06 [new] | `supplier_availability_dates` in Phase 1 (if the availability filter is in the MVP) or Phase 3 | Migration order |

---

## 13. Consistency notes on `MASTER_BLUEPRINT.md` (raised per §22)

1. **Notifications phase.** §9.1 (Phase 1) says the supplier is notified "email + in-app", but M19 Notifications is Phase 2. This schema creates `notifications` in Phase 1. Alternatively, Phase 1 sends email only.
2. **Plan limits before plans.** *Resolved in blueprint v2.0.2:* the catalogue is created in Phase 1 with Free only (§11.2). However, blueprint §5 still lists M26 (plans, features, limits) as Phase 4. It should say "catalogue + Free plan Phase 1; admin plan management and paid plans Phase 4".
3. **"Most viewed" sort and the analytics phase.** §7.4 offers "Most viewed (trailing 30 days)" in discovery (Phase 1), but view capture belongs to M25 (Phase 3). See DB-04.
4. **Market expansion.** *Resolved in blueprint v2.0.1:* §1.3 and §20.4 now limit scope to Kabankalan first, then Negros-wide (Occidental and Oriental), which matches the location seed plan in §9. The order in which other Negros areas are activated (`locations.is_active`) is OD-19.
5. **`supplier_locations` / `event_locations` naming.** The master prompt's names are mapped to `supplier_service_areas` and a shared `locations` table (§3 of this document). The blueprint's §7.3 "service area" wording is consistent with this.
6. **Matching criteria 3 and 4 (§8.3)** are near-duplicates ("not marked unavailable" vs "available, if availability data exists"). With only an unavailability table, #4 has no data source. Either drop it or define a positive availability source later.
7. **`suppliers.status` vs suspension (§7.2).** §7.2 says "no active suspension" as if it were separate from status, but §4.4 models `suspended` as a status value. This schema uses the status value plus `suspended_at`. No separate suspension table is needed unless time-boxed suspensions are required.
8. **ULIDs.** *Resolved in blueprint v2.0.2:* §11.1 now requires ULIDs on every API-exposed entity, including notifications. This schema keeps Laravel's standard `notifications.id` UUID (non-sequential) as the public identifier instead of adding a separate `ulid` column. If the owner wants a strict ULID there, use `HasUlids` on a custom `DatabaseNotification` model with `id CHAR(26)`.
