# Event collaborators (WP-2.17) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Album owners credit other registered suppliers; credited suppliers accept or decline; accepted credits show publicly on albums, feed cards and the collaborator's profile.

**Architecture:** One table `portfolio_album_collaborators` (one row per album+supplier, status column). A service (`AlbumCollaboratorService`) owns every transition, audit and notice. Two thin controllers: owner side under `supplier/businesses/{supplier}/albums/{album}/collaborators`, collaborator side under `supplier/businesses/{supplier}/collaborations`. Public data is added to `PublicSupplierResource` (albums + collaborations) and the feed payload.

**Tech Stack:** Laravel 12, MySQL/SQLite, PHPUnit; React + TypeScript, TanStack Query, zod, radix-ui Popover, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-24-event-collaborators-design.md`

## Global Constraints

- Brand spelling foreventsPh. No Supabase/RLS: Laravel policies and route groups only.
- Credits never create media rows, never count toward plan photo caps, never change ranking.
- Public payloads: accepted credits whose supplier is `publiclyEligible` only; fields `id` (supplier ulid), `name`, `slug`, `logo_url`, `role`.
- Cap `PortfolioAlbumCollaborator::MAX_PER_ALBUM = 10` non-removed credits per album.
- Notices: `InAppNotice::toSupplier(..., 'portfolio')`; no email.

## Review Focus

- Owner invites a supplier that is hidden/unpublished → 422, never a pending row.
- Collaborator member calls owner routes (album PATCH, collaborators POST) on the owner's business → 404 (not a member).
- Accepted collaborator later suspended → disappears from album popover, feed and their own Collaborations list.
- Album hidden or soft-deleted → its credits vanish from the collaborator's profile.
- Re-invite after decline → same row back to pending, no duplicate.

---

### Task 1: Data, service, routes (owner + collaborator side)

**Files:**
- Create: `database/migrations/2026_12_24_200000_create_portfolio_album_collaborators_table.php`, `app/Enums/CollaboratorStatus.php`, `app/Models/PortfolioAlbumCollaborator.php`, `app/Services/Suppliers/AlbumCollaboratorService.php`, `app/Http/Controllers/Api/Supplier/AlbumCollaboratorController.php`, `app/Http/Controllers/Api/Supplier/CollaborationController.php`, `tests/Feature/Api/AlbumCollaboratorsApiTest.php`
- Modify: `app/Models/PortfolioAlbum.php` (`collaborators()`, `acceptedCollaborators()`), `routes/api.php`

**Interfaces:**
- Produces: `PortfolioAlbumCollaborator` (`ulid`, `portfolio_album_id`, `supplier_id`, `supplier_category_id`, `role_label`, `status`, `invited_by_user_id`, `responded_at`); `->roleName(): ?string`.
- Service: `invite(Supplier $owner, PortfolioAlbum $album, User $by, Supplier $guest, ?int $categoryId, ?string $roleLabel)`, `remove(Supplier $owner, PortfolioAlbumCollaborator $c, User $by)`, `respond(Supplier $guest, PortfolioAlbumCollaborator $c, User $by, string $action)` with action `accept|decline|leave`.
- Routes: `GET|POST albums/{album}/collaborators`, `DELETE albums/{album}/collaborators/{collaborator}`, `GET collaborator-search?q=&category=`, `GET collaborations`, `POST collaborations/{collaborator}/{action}` where action in accept|decline|leave.

- [ ] Tests: invite several (201, pending, audit `supplier.collaborator.invited`, notice to guest members); duplicate non-removed → 422; re-invite after decline → same row pending; self → 422; unpublished guest → 422; cap 11th → 422; accept/decline only from pending; leave only from accepted; owner remove; guest member gets 404 on owner routes and on album PATCH; search excludes self and non-eligible.
- [ ] Implement; run `php artisan test --filter=AlbumCollaboratorsApiTest` → PASS.
- [ ] Commit `WP-2.17: album credits data, service and routes`.

### Task 2: Album-updated notice

**Files:** Modify `app/Services/Suppliers/PortfolioAlbumService.php`; test in the same test file.

- [ ] Test: owner renames album with one accepted collaborator → guest members get notice type `collaboration.album_updated`; photo order change → none.
- [ ] Implement: after `update()` saves, when dirty ∩ {title, description, event_type_id, location_id, event_month, supplier_category_id} non-empty, notify each accepted collaborator.
- [ ] Commit.

### Task 3: Public payloads

**Files:** Modify `app/Http/Controllers/Api/Public/SupplierDiscoveryController.php`, `app/Http/Resources/Public/PublicSupplierResource.php`, `app/Http/Controllers/Api/Public/PortfolioFeedController.php`; test `tests/Feature/Api/AlbumCollaboratorsPublicApiTest.php`.

- [ ] Tests: album `collaborators` lists accepted+eligible only; pending/declined/removed/suspended absent; collaborator profile `collaborations` lists owner album (`id`, `title`, `cover`, `owner {name, slug}`, `role`) only when album visible with public item and owner eligible; feed item `collaborators`; leak check (no emails/phones/`invited_by`); plan photo count unchanged.
- [ ] Implement, run, commit.

### Task 4: Frontend

**Files:** Create `resources/js/lib/supplier/collaborators-api.ts`, `resources/js/components/supplier/album-credits-dialog.tsx`, `resources/js/components/supplier/collaborations-section.tsx`, `resources/js/components/public/collaborators-popover.tsx`, `tests/frontend/behavior/collaborators.test.tsx`. Modify `portfolio-albums.tsx` (Credits button), `pages/supplier/portfolio.tsx` (section), `lib/public/discovery.ts`, `lib/public/feed.ts`, `pages/public/supplier.tsx` (album popover, Collaborations section, `?inquire=1`), `components/public/feed-card.tsx`.

- [ ] Vitest: popover lists owner + collaborators with View profile and Contact (`/suppliers/{slug}?inquire=1`); feed card shows "+ N"; Collaborations section labels "by {owner}".
- [ ] `npm test`, `npm run lint`, `npm run typecheck` → pass. Commit.

### Task 5: Docs and full checks

- [ ] `php artisan test`, `vendor/bin/pint --test`, `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`.
- [ ] Update `progress/HANDOFF.md`, `docs/CHANGELOG.md`, `docs/API_DOCUMENTATION.md`, roadmap row WP-2.17. Commit.
