# Admin email to suppliers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Admin page `/admin/messages` that emails one supplier or a status group, one queued email per recipient, audited.

**Architecture:** One admin API controller (`SupplierMessageController`) with three actions (supplier search, recipient count, send), a Form Request, a queued Laravel Notification on the `mail` channel, and one Inertia page. Recipients resolve through a single query method so count and send can never disagree.

**Tech Stack:** Laravel 12 (Notifications, database queue, `log` mailer), Spatie permissions, React + TypeScript + Inertia, TanStack Query, zod, Vitest, PHPUnit.

**Spec:** `docs/superpowers/specs/2026-12-22-admin-supplier-email-design.md`

## Global Constraints

- Brand spelling **foreventsPh** in the email and page.
- `MAIL_MAILER=log` stays; no provider, no new dependency.
- Authorization: API under `auth:sanctum`, `active`, `can:suppliers.moderate`; page under the existing `role.page:admin|super_admin,/admin/login` group.
- Subject: required, max 150. Body: required, max 5000, plain text.
- Audience values exactly: `all`, `verification_pending`, `verified`, `draft`, `supplier`.
- Recipients: active member users (`users.status = active`) of non-soft-deleted suppliers; one address once.
- No new tables (CLAUDE.md rule 8). Audit action name: `suppliers.messaged`.
- Commit subject prefix `WP-2.7a:`; commit by path, the working tree holds other uncommitted work.

## Review Focus

1. A user who belongs to two suppliers in the same group gets **one** email, not two. Test in Task 1.
2. Suspended/deactivated users and soft-deleted suppliers get nothing. Test in Task 1.
3. `audience=supplier` without `supplier`, or with an unknown ULID, is a 422, not a send to everyone. Test in Task 1.
4. Count = 0 is a 422 on send ("No suppliers match"), no audit row. Test in Task 1.
5. Message body with HTML/Markdown is shown as text, not rendered. Test in Task 1 (notification renders escaped).

---

### Task 1: API — recipients, count, send, notification

**Files:**
- Create: `app/Notifications/SupplierMessage.php`
- Create: `app/Http/Requests/Admin/SupplierMessageRequest.php`
- Create: `app/Http/Controllers/Api/Admin/SupplierMessageController.php`
- Modify: `routes/api.php` (inside the existing `can:suppliers.moderate` admin group)
- Test: `tests/Feature/Api/AdminSupplierMessageApiTest.php`

**Interfaces:**
- Produces (HTTP, all under `/api/v1/admin`):
  - `GET /supplier-messages/suppliers?q=` → `{ data: [{ id: ulid, name: string }] }`, name `LIKE %q%`, max 10, ordered by name; `q` required, min 2.
  - `GET /supplier-messages/count?audience=&supplier=` → `{ data: { recipients: int } }`
  - `POST /supplier-messages` body `{ audience, supplier?, subject, body }` → `202 { data: { recipients: int } }`
- `SupplierMessageController::recipients(string $audience, ?Supplier $supplier): Builder<User>` (private) — `User::query()->where('status', UserStatus::Active)->whereHas('suppliers', fn ($q) => /* audience filter */)` (`User::suppliers()` via `supplier_users`; `whereHas` already excludes soft-deleted suppliers and yields each user once). Used by both `count` and `store`.
  - `verification_pending` → `verification_status` in `pending`, `needs_info`; `verified` → `verified`; `draft` → `status = draft`; `supplier` → that supplier id; `all` → no filter.
- `SupplierMessage(string $subject, string $body)` Notification: `ShouldQueue`, `via()` → `['mail']`, `toMail()` → `MailMessage` with subject, greeting "Hello from foreventsPh", body split on blank lines into `->line()` calls (lines escape HTML).
- `SupplierMessageRequest`: rules for `audience` (`in:` the five values), `supplier` (`required_if:audience,supplier`, `exists:suppliers,ulid` excluding soft-deleted), `subject`, `body`. Count endpoint validates only `audience`/`supplier` (reuse the request's rules subset or a `validate()` call in the controller).
- Audit: `$audit->record('suppliers.messaged', $request->user(), $supplier /* null for groups */, changes: ['audience' => …, 'subject' => …, 'recipients' => n])`. Never put addresses or body in `changes`.

- [ ] **Step 1: Write the failing tests** (`setUp` seeds `RoleSeeder`, admin user with role `admin`; build suppliers with `Supplier::factory()` and attach members as existing tests do — check `tests/Concerns` and `SupplierFactory` for the member helper)
  - `test_guest_401_and_non_admin_403` on all three endpoints.
  - `test_count_per_audience`: suppliers in draft, pending, needs_info, verified → counts `all`=4, `verification_pending`=2, `verified`=1, `draft`=1.
  - `test_send_queues_one_notification_per_user`: `Notification::fake()`; one user member of two verified suppliers; POST `verified` → 202, `recipients`=1, `Notification::assertSentToTimes($user, SupplierMessage::class, 1)`.
  - `test_inactive_users_and_deleted_suppliers_excluded`: suspended user + soft-deleted supplier → count 0.
  - `test_supplier_audience_requires_valid_supplier`: missing `supplier` → 422 `supplier`; unknown ULID → 422; `Notification::assertNothingSent()`.
  - `test_zero_recipients_is_422_and_not_audited`.
  - `test_send_is_audited_without_addresses`: `AuditLog::where('action','suppliers.messaged')->sole()->changes` equals `['audience'=>'verified','subject'=>'Hi','recipients'=>1]`.
  - `test_validation_limits`: subject 151 chars → 422; body 5001 → 422.
  - `test_search_returns_max_10_by_name`.
  - `test_mail_renders_body_as_text`: `(new SupplierMessage('S', "<b>x</b>"))->toMail($user)->render()` contains `&lt;b&gt;x&lt;/b&gt;` and `foreventsPh`.

- [ ] **Step 2: Run, expect failures**
  Run: `php artisan test --filter=AdminSupplierMessageApiTest`
  Expected: FAIL (404 routes / class not found).

- [ ] **Step 3: Implement** the four files above per Interfaces. Send with `Notification::send($users, new SupplierMessage(...))` after `->get()`; reject with `ValidationException::withMessages(['audience' => 'No suppliers match this audience.'])` when empty.

- [ ] **Step 4: Run, expect pass**
  Run: `php artisan test --filter=AdminSupplierMessageApiTest` → all PASS.
  Run: `vendor/bin/pint --test` → PASS.

- [ ] **Step 5: Commit** (by path)
  `git add -- <files> && git commit -m "WP-2.7a: admin supplier message API" -- <files>`

### Task 2: Admin page `/admin/messages`

**Files:**
- Create: `resources/js/lib/admin/messages-api.ts`
- Create: `resources/js/pages/admin/messages.tsx`
- Modify: `routes/web.php` (add `Route::inertia('/messages', 'admin/messages')->name('admin.messages')` in the admin group)
- Modify: `resources/js/layouts/admin-layout.tsx` (nav item `{ to: '/admin/messages', label: 'Message suppliers' }` before Audit logs)
- Modify: `tests/frontend/support/render-with-providers.tsx` (add `messages` to the `audit-logs|best-of` admin route regex)
- Modify: `tests/Feature/PageRoutesTest.php` (assert `/admin/messages` renders `admin/messages` for admin, like `/admin/best-of`)
- Test: `tests/frontend/behavior/admin-messages.test.tsx`

**Interfaces:**
- Consumes: Task 1 HTTP endpoints.
- Produces in `messages-api.ts` (use `api` + zod like `review-api.ts`):
  - `type MessageAudience = 'all' | 'verification_pending' | 'verified' | 'draft' | 'supplier'`
  - `searchSuppliers(q: string): Promise<{ id: string; name: string }[]>`
  - `countRecipients(audience: MessageAudience, supplier?: string): Promise<number>`
  - `sendSupplierMessage(input: { audience: MessageAudience; supplier?: string; subject: string; body: string }): Promise<number>`

Page behavior: radio group for audience (labels: "All suppliers", "Verification pending", "Verified", "Profile not submitted", "One supplier"); "One supplier" shows a search input (min 2 chars) and result buttons; subject input; body textarea; **Send** opens a confirm step "This will email N suppliers." with **Confirm send** / **Cancel**; success shows "Queued N emails." and clears the form; errors via `FormAlert`/field errors like existing admin pages. Follow `UI_UX_GUIDELINES.md` and existing `components/ui`.

- [ ] **Step 1: Write failing tests** (mock `@/lib/admin/messages-api` like `best-of.test.tsx` mocks `review-api`; render `/admin/messages` as an admin via `createMe`)
  - `shows recipient count and sends after confirm`: pick "Verified", fill subject/body, click Send → text "This will email 3 suppliers." (`countRecipients` resolves 3); Confirm send → `sendSupplierMessage` called with `{ audience: 'verified', subject, body }`; "Queued 3 emails." shown.
  - `cancel does not send`.
  - `one supplier requires a pick`: choose "One supplier", search "Lens" → pick "Lens Studio" → send payload has `supplier: '01j…'`.
  - `shows server field errors` (422 on subject).

- [ ] **Step 2: Run, expect fail** — `npm test -- admin-messages` → FAIL.

- [ ] **Step 3: Implement** the api module, page, route, nav item, test-support regex, PageRoutesTest case.

- [ ] **Step 4: Run, expect pass**
  `npm test -- admin-messages` PASS; `npm run lint`, `npm run typecheck` PASS; `php artisan test --filter=PageRoutesTest` PASS.

- [ ] **Step 5: Commit** (by path) `WP-2.7a: admin Message suppliers page`.

### Task 3: Docs and full check

**Files:**
- Modify: `docs/API_DOCUMENTATION.md` (three endpoints), `docs/CHANGELOG.md`, `docs/DEVELOPMENT_ROADMAP.md` (add WP-2.7a row: Done, log mailer; WP-2.7 remains for in-app + provider), `progress/HANDOFF.md`.

- [ ] **Step 1:** Update the four docs.
- [ ] **Step 2:** Run full suite: `php artisan test`, `vendor/bin/pint --test`, `npm test`, `npm run lint`, `npm run typecheck`. Report exact results; failures caused by the pre-existing uncommitted two-factor work are reported, not fixed here.
- [ ] **Step 3:** Manual check: `composer dev`, send to "Verified" from `/admin/messages`, confirm the email appears in `storage/logs/laravel.log`.
- [ ] **Step 4: Commit** (by path) `WP-2.7a: docs for admin supplier messages`.
