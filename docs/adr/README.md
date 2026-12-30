# Architecture & product decision records

| ADR | Title | Status | Date |
|---|---|---|---|
| ADR-0001 | Owner scope amendments (Vercel + Supabase, no customer accounts, Messenger inquiries, no ID verification) | **Superseded by ADR-0002**. The file was referenced by the old blueprint but never found on disk | 2026-12-17 |
| [ADR-0002](ADR-0002-adopt-laravel-react-mysql-master-prompt.md) | Adopt the Laravel + React/Vite + MySQL master prompt; supersede MASTER_BLUEPRINT.mb | Accepted; §2 (two applications) superseded by ADR-0007 | 2026-12-19 |
| [ADR-0003](ADR-0003-single-repository.md) | One GitHub repository for the whole workspace (apps stay separate) | Accepted | 2026-12-19 |
| [ADR-0004](ADR-0004-google-only-supplier-sign-in.md) | Suppliers sign in with Google only; admins keep password sign-in | Accepted | 2026-12-20 |
| [ADR-0005](ADR-0005-behance-style-ux.md) | Behance-style look (teal accent since 2026-12-25, Source Sans 3), masonry feed and supplier profile | Accepted | 2026-12-20 |
| [ADR-0006](ADR-0006-google-only-customer-sign-in.md) | Customers sign in with Google only (amends REQ-M15-01) | Accepted | 2026-12-20 |
| [ADR-0007](ADR-0007-laravel-inertia-monolith.md) | One Laravel application with React through Inertia and Fortify (supersedes ADR-0002 §2) | Accepted | 2026-12-22 |
| [ADR-0008](ADR-0008-event-planner.md) | Event planner, published plans and "Use this plan" (amends ADR-0005 §5) | Accepted | 2026-12-25 |
| [ADR-0009](ADR-0009-event-organizer.md) | Event organizer: private records, roles, proposals, and what waits for the owner (replaces ADR-0008 decision 8) | Accepted | 2026-12-25 |
| [ADR-0010](ADR-0010-photos-on-google-drive.md) | Supplier photos on Google Drive, moved by a command (amends ADR-0002 for photos) | Accepted | 2026-12-30 |
| [ADR-0011](ADR-0011-inquiry-limits-and-repeats.md) | Inquiry limits per account, and one saved inquiry per repeat (supersedes the BR-112 numbers of 2026-12-23) | Accepted | 2026-12-30 |

New ADRs: copy the structure of ADR-0002 (context, decision, consequences, rollback), number sequentially, and add a row here and an entry in `../CHANGELOG.md`. A proposal is not a decision until the owner accepts it.
