# 02. System inventory

Audited version: commit `815aaf9` on `main`, 30 December 2026. Everything below was read from the code, not from the project's other documents.

## Technology

| Layer | What is used |
|---|---|
| Backend | PHP 8.4, Laravel 13, one application (ADR-0007) |
| Frontend | React 19, TypeScript 7, Inertia 3 without server rendering, Tailwind 4, TanStack Query, React Hook Form, Zod, Radix |
| Sign-in | Google for customers and suppliers; Laravel Fortify password sign-in for admins, with two-factor sign-in for super admins; Sanctum session cookies |
| Database | MySQL 8 is the target. The owner's computer runs MariaDB 10.11 |
| Files | Laravel Filesystem on local disk; Google Drive optional for supplier photos (ADR-0010) |
| Background work | Database queue, Laravel scheduler |
| Tests | PHPUnit, Vitest, Playwright; GitHub Actions runs them on SQLite |

## Size

| Item | Count |
|---|---|
| Tracked files | 1,533 |
| PHP in `app/` | about 45,600 lines |
| TypeScript in `resources/js/` | about 39,200 lines |
| Page components | 89 |
| Models | 83 |
| Migrations | 104 |
| Routes | 498: 109 web, 37 public API, 66 account API, 113 supplier API, 173 admin API |
| `TODO` or `FIXME` comments | 0 |
| `shortcut:` comments (known limits, each with an upgrade condition) | 35 |

## User roles

| Role | How they enter | What they can do |
|---|---|---|
| Guest | No account | Browse work and suppliers, search, filter, read guides and rankings, send an inquiry |
| Customer | Google | All of the above, plus saved suppliers, inquiry history, messages, event requests, proposals, event planner, support, data export, account deletion |
| Supplier owner | Google | Business profile, photos, services, packages, inquiries, leads, open jobs, proposals, quotations, Promo Studio, verification, dashboard, plan |
| Supplier team member | Invitation | Business work without owner-only actions |
| Admin | Email and password | Review queues, users, catalogue, payments, content, reports |
| Super admin | Email, password and second factor | Admin work plus restricted settings |

## Modules

| Module | State | Evidence |
|---|---|---|
| Discovery: work feed, suppliers, search, filters, categories, towns | Working | PHP, browser and probe tests |
| Supplier profile and portfolio | Working | Same |
| Guest inquiry and Messenger handoff | Working; handoff tested up to opening Messenger | H-06 and M-01 apply |
| Inquiry messages | Working | PHP and browser tests |
| Event requests, matching, leads, open jobs, proposals | Working | PHP and browser tests |
| Event planner and organizer | Working | PHP tests; see 10 for the browser journeys |
| Rankings and recognition | Working | PHP tests |
| Verification | Working | PHP tests |
| Subscriptions with manual GCash payment | Working; not on sale (`is_public` is false in the seed) | H-02 applies |
| Featured weeks (paid, labelled) | Working | PHP tests |
| Promo Studio and Content Studio | Working | PHP and browser tests |
| Notifications in the app | Working | PHP tests |
| Email notifications | Code works; no production mail provider chosen | H-05 |
| Support tickets and help chat | Working | PHP tests |
| Reviews and ratings | Not built (owner decision OD-14); no placeholder ratings are shown | |
| Online payment gateway | Not built (OD-06) | |
| Push notifications | Not built (WP-5.3, after launch) | |
| `content_reports`, `platform_settings`, `user_profiles` | The project rules list these as frozen Phase 1 schema. Reports and settings are now used by the code, so that rule is out of date | |

## Page map

- **Public:** `/`, category, town, town and service, supplier profile, event planner, shared plans, full packages, guides, rankings, best of the month, about, contact, terms, privacy.
- **Account:** overview, inquiries, event requests, proposals, plans, saved, notifications, support.
- **Supplier:** photos, services and packages, inquiries, leads, open jobs, quotations, Promo Studio, verification, dashboard, recognition, plan, welcome, invitation.
- **Admin:** overview, verification, publication, reports, review requests, event requests, event plans, payments, support, editorial and ranking tools, featured, guides, Content Studio, promo templates, users, messages, plans, categories, event types, locations, search words, KPI report, audit logs.

## Background jobs

Subscriptions, event request and proposal expiry, matching, reminders, ranking updates, purging of deleted accounts, old personal data and verification evidence, and share-card pruning run from the scheduler. The admin overview warns when the scheduler or queue has not run. This warning was seen working during the audit.

## External services

| Service | Purpose | State |
|---|---|---|
| Google sign-in | Customer and supplier accounts | In code; the live flow was not tested here |
| Messenger (Meta) | Conversation after an inquiry | Link only |
| SMTP mail | Password reset, seven notice types, admin messages | Provider undecided |
| Google Drive | Photo storage | Optional and switched off |
| GCash | Supplier payment | Manual: QR code and receipt picture |

## What a new production database still needs

After `migrate` and `db:seed`, which were run successfully on an empty MySQL 8.0.46 database (63 seconds):

1. A super admin (`php artisan app:create-admin`).
2. Approved legal and consent texts in place of `draft-v1`.
3. If Pro is sold: the plan made public, payment instructions and the GCash QR code.

## Differences between the brief and the project

- The brief says "eventually the Philippines". The owner's decision in the blueprint is Negros only, so nationwide readiness was not assessed.
- The brief expects reviews and online payment to be checked. Neither exists, by decision.
