# foreventsPh — User roles and permissions

| | |
|---|---|
| Document | FEPH-RBAC-001 |
| Version | 0.1.0 |
| Date | 2026-12-19 |
| Governed by | `MASTER_BLUEPRINT.md` §3 (roles), §4.4 (lifecycle), §8.5 (lead visibility), §11.3 (data ownership), §13 (authorization), §14 (privacy) |
| Related | `API_DOCUMENTATION.md` (endpoints and auth per route), `SECURITY_GUIDELINES.md` (controls) |

> **Status — read first.** Implementation status is tracked in `progress/IMPLEMENTATION_STATUS.md`; this document describes the role and permission contract, with each capability implemented per phase work package. Supplier verification policy OD-02 was approved 2026-12-19: flexible business-activity evidence, manual administrator review, and no government-ID requirement.

---

## 1. Roles

### 1.1 Role catalogue (blueprint §3.1)

| Role | How obtained | Scope | Phase |
|---|---|---|---|
| `guest` | No account | Browse and search published suppliers, view profiles and portfolios, send a direct inquiry [R] ([TBD OD-03]), report content | 1 |
| `customer` | Self-registration (`account_type: customer`) | Own profile, favorites, event requests, inquiries sent while signed in, proposals received, notifications | 2 |
| `supplier` | Self-registration as supplier (`account_type: supplier`) | Only the businesses the user belongs to through `supplier_users` | 1 |
| `admin` | Created by a `super_admin` only; **never** through public signup [C] | Platform operations: verification, moderation, taxonomy, checking payments; every action audited | 1 |
| `super_admin` [R] | Seeded or created via an Artisan CLI command on the server | Everything `admin` can do, plus managing admins, platform settings and plan governance | 1 |

### 1.2 Supplier membership roles (`supplier_users.role`) [R]

| Membership role | Meaning | Status |
|---|---|---|
| `owner` | Created the business or received ownership; manages members, billing, verification, publication and deletion | Phase 1 |
| `staff` | Edits content and handles inquiries/leads for the business; no billing, membership, verification submission or deletion | Modeled now; enabled only when approved [TBD OD-10] (default: owner-only) |

A business must always have at least one `owner`. Ownership transfer is an owner action confirmed by password [R].

### 1.3 How roles are assigned

- `customer` and `supplier` are granted by the registration endpoint from a **server-side allowlist** of `account_type` values (`customer`, `supplier`). The request can never name `admin` or `super_admin`; unknown values return `422`.
- A user who registered as one type can **add** the other from account settings (e.g. "Also register a business") [R]. Adding `supplier` grants the role; supplier access to a business still requires a `supplier_users` row.
- `admin` is created only by a `super_admin` through `/admin/admins` (planned) and is audited. `super_admin` is created only by a server-side Artisan command or a seeder run by the operator.
- Membership rows (`supplier_users`) are created when an owner creates a business (owner) or invites staff (staff, OD-10). Invitations are accepted by the invitee's own signed-in account.

### 1.4 No self-escalation [C]

- Role and membership fields are **never** mass-assignable: they are not in the model's fillable list, never read from request payloads in update endpoints, and only changed by dedicated, authorised actions.
- Admin creation, role grants/revocations and membership changes are written to `audit_logs`.
- The frontend never decides permissions; hidden buttons are UX only. Every request is authorised on the server by Policies/Gates (blueprint §3.2, §13).
- Suspended users keep their roles but fail every authenticated request (checked by middleware) [R].

### 1.5 Dual customer + supplier accounts [R]

One account may hold both `customer` and `supplier` roles (a supplier who hires another supplier is also a customer). Rules:
- Customer data (favorites, event requests) and supplier data (business, leads) stay separate; switching context in the UI does not change permissions.
- A user can never send an inquiry or proposal **to a business they are a member of**, and matching never distributes their own event request to a business they belong to.
- Admin accounts should be separate, dedicated accounts and not double as supplier/customer accounts in production [R].

### 1.6 Recommended implementation [R]

- **spatie/laravel-permission 8.6 is installed** (WP-1.1, 2026-12-19; teams disabled). `RoleSeeder` creates the global roles (`customer`, `supplier`, `admin`, `super_admin`) and the admin permissions of §4.2: `admin` gets all except `settings.manage`, `admins.manage`, `plans.manage` and `payments.adjust`, which are `super_admin` only. `customer` and `supplier` have no global permissions; supplier access comes from `supplier_users` and Policies.
- Alternative if the dependency is not approved: a `user_roles` pivot (or a small set of boolean/enum columns) plus Gates defined in code.
- In both options, **business ownership is not a global role**: it is resolved through `supplier_users` in Policies.

---

## 2. Permission matrix

Legend: ✓ allowed · **own** = only records they own or belong to · **party** = only records they are a party to · **audited** = allowed, and each access/action writes an audit log · — = not allowed · Phase = earliest phase. "Supplier (owner)" and "Supplier (staff)" act only on businesses where they hold that membership; staff column applies once OD-10 is approved. `super_admin` has every admin capability plus those marked SA.

### 2.1 Public discovery (M01–M06, M14, M31, M32)

| Capability | Guest | Customer | Supplier (owner) | Supplier (staff) | Admin | Super admin | Phase |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| View homepage, categories, locations, event types (M01, M03, M04) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 1 |
| Search/filter published suppliers (M02) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 1 |
| View published supplier profile and portfolio (M05, M06) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 1 |
| View unpublished/draft supplier profile | — | — | own | own | audited | audited | 1 |
| About/Contact/Terms/Privacy, contact form (M14) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 1 |
| Report a supplier/portfolio item | ✓ (throttled) | ✓ | ✓ | ✓ | — | — | 1 |
| SEO landing pages and guides (M31) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 5 |
| Install/use PWA (M32) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 5 |

### 2.2 Inquiries and messages (M07, M18)

| Capability | Guest | Customer | Supplier (owner) | Supplier (staff) | Admin | Super admin | Phase |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| Send direct inquiry to a published supplier (consent required) | ✓ [R] (OD-03) | ✓ | ✓ as customer, never to own business | — to own business | — | — | 1 |
| View inquiries addressed to the business | — | — | own | own | audited | audited | 1 |
| Update inquiry status/outcome (supplier side) | — | — | own | own | — | — | 1 |
| Mark inquiry as spam | — | — | own (report) | own (report) | ✓ | ✓ | 1 |
| View own sent inquiries (signed in) | — | own | own (as customer) | — | — | — | 2 |
| Send/read inquiry messages | — | party | party | party | audited (moderation) | audited | 2 |
| Report abusive message | — | party | party | party | — | — | 2 |

### 2.3 Accounts and notifications (M08, M15, M19)

| Capability | Guest | Customer | Supplier (owner) | Supplier (staff) | Admin | Super admin | Phase |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| Register as supplier (M08) | ✓ | ✓ (add role) | — | — | — | — | 1 |
| Register as customer (M15) | ✓ | — | ✓ (add role) | ✓ (add role) | — | — | 2 |
| Login, logout, reset password, verify email | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 1 |
| Edit own account, change password | — | own | own | own | own | own | 1 |
| Export own data / request deletion | — | own | own | own | own | own | 1 |
| Read own notifications and preferences (M19) | — | own | own | own | own | own | 2 |
| View/suspend/reinstate user accounts | — | — | — | — | audited | audited | 1 |
| Create/disable admin accounts | — | — | — | — | — | SA | 1 |

### 2.4 Supplier business (M09–M12, M20)

| Capability | Guest | Customer | Supplier (owner) | Supplier (staff) | Admin | Super admin | Phase |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| Create a business profile (draft) | — | — | ✓ (supplier role) | — | — | — | 1 |
| Edit profile, categories, service areas, logo/cover (M09) | — | — | own | own | oversight: moderation actions only, audited | audited | 1 |
| Change name, slug (creates redirect), public email, phone, website and social pages (BR-030) | — | — | own | — | audited | audited | 1 |
| Manage services and packages (M10) | — | — | own | own | — | — | 1 |
| Upload/edit/reorder/delete portfolio items, within plan limit (M11) | — | — | own | own | hide/restore (moderation), audited | audited | 1 |
| Manage external video links (M11) | — | — | own | own | hide, audited | audited | 1 |
| Manage unavailable dates | — | — | own | own | — | — | 1 |
| Submit business-activity evidence (file upload or evidence link; no government ID, OD-02) (M12) | — | — | own | — | — | — | 1 |
| Submit for review; self-unpublish/re-publish after approval (M12) | — | — | own | — | — | — | 1 |
| Approve / request info / reject verification; revoke badge (M12) | — | — | — | — | ✓ reason required, audited | ✓ | 1 |
| Publish / unpublish / suspend / reject / reinstate a supplier (M12) | — | — | — | — | ✓ reason required, audited | ✓ | 1 |
| Delete business (soft delete) | — | — | own | — | audited | audited | 1 |
| Manage staff members (OD-10) | — | — | own | — | — | — | 2+ |
| Supplier dashboard (M20) | — | — | own | own | — | — | 2 |

### 2.5 Customer workflows (M16, M17, M24)

| Capability | Guest | Customer | Supplier (owner) | Supplier (staff) | Admin | Super admin | Phase |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| Save/unsave favorite suppliers (M16) | — | own | own (as customer) | — | — | — | 2 |
| Create, edit (draft), submit, cancel, close event request (M17) | — | own | own (as customer) | — | — | — | 2 |
| View event request details | — | own | limited fields if matched (§3.1) | limited fields if matched | audited | audited | 2 / 3 |
| Mark event request `rejected_spam` | — | — | — | — | ✓ audited | ✓ | 2 |
| Compare proposals for own request (M24) | — | own | — | — | — | — | 3 |
| Accept / decline a proposal | — | own | — | — | — | — | 3 |

### 2.6 Lead generation (M21–M25)

| Capability | Guest | Customer | Supplier (owner) | Supplier (staff) | Admin | Super admin | Phase |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| Run matching and distribute leads (M21) | — | — | — | — | system job; manual re-match audited | ✓ | 3 |
| View `lead_matches` scores/reasons | — | — | — | — | ✓ audited | ✓ | 3 |
| View lead inbox and lead detail (M22) | — | — | own | own | audited | audited | 3 |
| Decline a lead (free) | — | — | own | own | — | — | 3 |
| Invalidate a lead (invalid/duplicate/spam) | — | — | — | — | ✓ audited | ✓ | 3 |
| Create/edit draft, send, withdraw proposals (M23) | — | — | own | own | — | — | 3 |
| View sent proposals | — | recipient | own | own | audited | audited | 3 |
| View own business analytics (M25) | — | — | own | own | ✓ | ✓ | 3 |
| View platform analytics and KPIs (M25) | — | — | — | — | ✓ | ✓ | 3 |

### 2.7 Monetization (M26–M29)

| Capability | Guest | Customer | Supplier (owner) | Supplier (staff) | Admin | Super admin | Phase |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| View public plans and prices (M26) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 4 |
| View own entitlements | — | — | own | own | ✓ | ✓ | 1 (defaults) / 4 |
| Create/edit plans, features, limits, payment instructions (M26, BR-237) | — | — | — | — | — | SA, audited | 4 |
| View own subscription and payment history (M27) | — | — | own | — | ✓ | ✓ | 4 |
| Upgrade / cancel subscription; submit payment reference (M27) | — | — | own | — | — | — | 4 |
| Confirm / reject payments, view subscriptions (M27) | — | — | — | — | ✓ audited | ✓ | 4 |
| Refund payments; give, change, extend or end a plan by hand (M27, BR-237) | — | — | — | — | — | SA, reason required, audited | 4 |
| Manage featured placements (M28) | — | — | view own | view own | ✓ audited | ✓ | 4 |
| View own lead-credit balance and transactions (M29) | — | — | own | — | ✓ | ✓ | 4 (if validated) |
| Spend credits (explicit paid action) (M29) | — | — | own | — | — | — | 4 (if validated) |
| Adjust credits manually (M29) | — | — | — | — | ✓ reason required, audited | ✓ | 4 (if validated) |

### 2.8 Reviews (M30) — eligibility [TBD OD-14]

| Capability | Guest | Customer | Supplier (owner) | Supplier (staff) | Admin | Super admin | Phase |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| Read published reviews | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 5 |
| Write/edit/delete a review when eligible | — | own | as customer, never for own business | — | — | — | 5 |
| Respond to a review of own business | — | — | own | — | — | — | 5 |
| Report a review | — | ✓ | ✓ | ✓ | — | — | 5 |
| Hide/restore reviews | — | — | — | — | ✓ audited | ✓ | 5 |

### 2.9 Platform administration (M13, M33)

| Capability | Guest | Customer | Supplier (owner) | Supplier (staff) | Admin | Super admin | Phase |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| Manage categories, event types, locations (M13) | — | — | — | — | ✓ audited | ✓ | 1 |
| Answer review requests (O-05; account requests also need `users.manage`) | — | — | — | — | ✓ audited | ✓ | 2 |
| Moderate portfolio items and resolve reports (M33) | — | — | — | — | ✓ audited | ✓ | 1 |
| Handle data-subject requests (M33) | — | — | — | — | ✓ audited | ✓ | 1 |
| View audit logs (M33) | — | — | — | — | ✓ | ✓ | 1 |
| Export data (M33) | — | — | — | — | ✓ audited | ✓ | 3–4 |
| Edit platform settings (M33) | — | — | — | — | — | SA, audited | 1–4 |
| Manage planning guides (M31) | — | — | — | — | ✓ audited | ✓ | 5 |

---

## 3. Data visibility rules

### 3.1 Event-request leads — what a supplier sees (blueprint §8.5) [R]

| Stage | Supplier member can see | Hidden |
|---|---|---|
| Not matched | Nothing | Everything |
| Matched (lead distributed), before responding | Event type, event date, city/municipality, guest count, **budget band** (not exact budget unless the customer chose to share it), requested services, notes | Customer name, email, mobile, any other contact or identifier; other suppliers who received the lead; other suppliers' proposals |
| After the supplier submits a proposal, **or** after the customer accepts contact | Customer's **chosen** contact details only, per the consent given at submission (§3.3) | Contact channels the customer did not choose; other suppliers' proposals |
| Declined / expired lead | The limited fields already seen; no contact reveal | Contact details |

Enforcement: separate API Resources per stage (e.g. `LeadPreviewResource` vs `LeadContactResource`), chosen by `LeadDistributionPolicy::viewContact()`; leakage tests assert the absence of contact fields before the reveal condition (NFR-07).

> Note for owner review: revealing contact as soon as **any** proposal is sent lets a supplier send a minimal proposal just to obtain contact details. Consider requiring the customer to open/accept the proposal first, or rate-limiting proposals and monitoring proposal quality. This is a recommendation, not a change to the blueprint.

### 3.2 Direct inquiries

- The supplier members of the addressed business see the name and the contact details the customer entered in that inquiry (the customer sent them deliberately to that one supplier, with consent).
- Inquiry contents are never shown on public endpoints and never shared with other suppliers.
- Admins can read inquiries only for moderation (spam, abuse reports); each read of private fields is audited.

### 3.3 Customer contact consent (blueprint §14.3) [C]

- Consent is an explicit, unticked checkbox at submission (inquiry or event request). The server stores `consented_at` (UTC timestamp) and `consent_version` (identifier of the exact wording shown) with the record; submissions without consent are rejected with `422`.
- The consent wording names what is shared (event details; chosen contact details) and with whom (the addressed supplier, or up to N matched suppliers per category, blueprint §8.4).
- Withdrawing consent stops further distribution; contact already revealed to a supplier cannot be recalled, which the wording states.

### 3.4 General visibility

| Data | Visible to |
|---|---|
| Published supplier profile, services, packages, visible portfolio | Everyone |
| Draft/unpublished/suspended supplier data, hidden portfolio items | Supplier members; admins (audited) |
| Verification submission metadata, evidence links and admin notes | Supplier members of the submitting business; private file downloads/removal are admin-only and audited |
| Supplier analytics | Supplier members (detail per plan); admins |
| Customer profile, favorites | The customer; admins (audited) |
| Event request full details and contact | The customer; admins (audited); matched suppliers per §3.1 |
| Proposals | The sending supplier's members; the receiving customer; admins (audited) |
| Payments, subscriptions, credits | Supplier owner; admins |
| Audit logs | Admins |

Unauthorised access to private records returns `404 NOT_FOUND` (policy `denyAsNotFound()`), not `403`, so record existence is not revealed [R].

---

## 4. Policies and Gates plan [C]/[R]

All checks live in Laravel Policies (model-level) and Gates (admin capabilities), called from controllers (`$this->authorize()` / `Gate::authorize()`) or `can:` middleware. Form Requests may call policies in `authorize()`. Supplier ownership is resolved through `supplier_users` via a single helper, e.g. `$user->isMemberOf($supplier, roles: ['owner','staff'])`, so every policy applies the same rule.

### 4.1 Policies

| Policy | Model | Ownership rule enforced | Phase |
|---|---|---|---|
| `SupplierPolicy` | `Supplier` | `view`: published and not deleted/suspended, or member, or admin. `update`, `manageCategories`, `manageServiceAreas`, `manageMedia`: member (owner/staff), except an editor over the plan's team size, who has `view` only (BR-032). `updateIdentity` (name, slug, contact details; BR-030), `askReview` (review of a decision, also while suspended; BR-317), `submitForReview`, `submitVerification`, `publish`/`unpublish` (self, only after approval), `delete`, `manageMembers`: **owner** only. `viewAnalytics`: member. Admin lifecycle actions use Gates (§4.2) | 1 |
| `SupplierServicePolicy` | `SupplierService` | Member of `service.supplier`; public view only when the supplier is published | 1 |
| `SupplierPackagePolicy` | `SupplierPackage` | Member of `package.supplier`; public view only when the supplier is published | 1 |
| `PortfolioItemPolicy` | `PortfolioItem` | Member of `item.supplier` for create/update/reorder/delete; `create` also checks the plan limit (`EntitlementService`) inside a transaction with a row lock; public view only if item visible, not `hidden_by_plan`/moderated, and supplier published. No cross-supplier access [C] | 1 |
| `MediaAssetPolicy` [R] | `MediaAsset` | Member of the owning supplier; originals never public | 1 |
| `SupplierVerificationPolicy` [R] | `SupplierVerification` | Owner of the supplier may submit/view own; admins decide via Gate | 1 |
| `SupplierInquiryPolicy` | `SupplierInquiry` | `view`/`update` (status, outcome): member of `inquiry.supplier`, or the customer user who sent it (customer-side fields only); `create`: supplier is published and caller is not a member of it; admin moderation via Gate | 1 |
| `InquiryMessagePolicy` | `InquiryMessage` | `viewAny`/`create`: party to the parent inquiry (sending customer or member of the addressed supplier) and inquiry not `closed`/spam; `report`: party | 2 |
| `FavoritePolicy` [R] | `Favorite` | Customer owns the favorite; target supplier published | 2 |
| `EventRequestPolicy` | `EventRequest` | `view`/`update`/`submit`/`cancel`/`close`: the customer who owns it; `update` only in `draft`; suppliers never access the model directly (only through `LeadDistributionPolicy`); admin via Gate | 2 |
| `NotificationPolicy` [R] | `DatabaseNotification` | `notifiable` is the current user | 2 |
| `LeadDistributionPolicy` | `LeadDistribution` | `view`/`decline`: member of `distribution.supplier`; `viewContact`: same, **and** (a proposal from this supplier is `sent` **or** the customer accepted contact) **and** consent recorded (§3.1); `unlock` (Phase 4): owner, explicit paid action | 3 |
| `SupplierProposalPolicy` | `SupplierProposal` | `create`: member of the supplier **holding** the referenced lead distribution or inquiry; `update`/`delete`: member and status `draft`; `send`/`withdraw`: member, valid state; `view`: member, or the customer who owns the request/inquiry; `accept`/`decline`: that customer only | 3 |
| `SupplierSubscriptionPolicy` | `SupplierSubscription` | `view`: member of the supplier; `upgrade`/`cancel`/`submitPayment`: **owner** only; admin adjustments via Gate | 4 |
| `SubscriptionPaymentPolicy` [R] | `SubscriptionPayment` | `view`: supplier owner; confirm/refund via admin Gate | 4 |
| `LeadCreditTransactionPolicy` [R] | `LeadCreditTransaction` | `view`: supplier owner; adjustments via admin Gate | 4 |
| `ReviewPolicy` | `Review` | `create`: customer eligible per OD-14 (e.g. accepted proposal/confirmed inquiry with that supplier), not a member of the reviewed supplier, one per eligible engagement; `update`/`delete`: author; `respond`: owner of the reviewed supplier; `report`: signed-in user; moderation via Gate | 5 |
| `UserPolicy` [R] | `User` | Users manage only themselves; admin view/suspend via Gate; only `super_admin` manages admins | 1 |
| `ReportPolicy` [R] | `Report` | Reporter may view own report status; resolution via Gate | 1 |

Blueprint §13 names the policies Supplier, PortfolioItem, Package, Inquiry, EventRequest, Proposal and Subscription; the table above uses the fuller class names (`SupplierPackagePolicy`, `SupplierInquiryPolicy`, `SupplierProposalPolicy`, `SupplierSubscriptionPolicy`) and adds the missing ones.

### 4.2 Admin Gates [R]

| Gate | Allowed | Used for |
|---|---|---|
| `admin.access` | admin, super_admin | Entry to every `/admin/*` route (middleware) |
| `suppliers.verify` | admin | Verification decisions, badge revocation |
| `suppliers.moderate` | admin | Publish/unpublish/suspend/reject/reinstate, portfolio hide/restore |
| `taxonomy.manage` | admin | Categories, event types, locations |
| `reports.manage` | admin | Abuse/takedown reports |
| `inquiries.moderate` | admin | Read inquiries for moderation, spam flag |
| `event-requests.moderate` | admin | Monitor requests, `rejected_spam`, re-match, lead invalidation |
| `users.manage` | admin | View/suspend/reinstate users |
| `content-studio.manage` | admin | Make, review, approve, download and record social media posts, and manage their templates (WP-9.19) |
| `support.manage` | admin | Read and answer support tickets, write internal notes, assign, resolve and close (WP-9.18) |
| `privacy-requests.manage` | admin | Data-subject requests |
| `analytics.platform` | admin | Platform KPIs |
| `promo-templates.manage` | admin | Promo Studio templates, collections and template use (WP-2.15) |
| `plans.manage` | super_admin (O-07, 2026-12-24) | Plans, prices, features, limits, payment instructions, grace days |
| `payments.manage` | admin | View payments and subscriptions, confirm or reject a payment |
| `payments.adjust` | super_admin (O-07) | Refunds, and giving, changing, extending or ending a plan by hand |
| `featured.manage` | admin | Featured placements |
| `reviews.moderate` | admin | Review moderation |
| `audit-logs.view` | admin | Audit log search |
| `data.export` | admin | Data exports |
| `settings.manage` | super_admin | Platform settings |
| `admins.manage` | super_admin | Create/disable admins |

Rules:
- `super_admin` passes admin Gates explicitly (listed per Gate or through a narrow `Gate::before` limited to admin abilities). **No** blanket `Gate::before` that lets any admin pass supplier/customer ownership policies: admins do not write supplier content or send proposals on a supplier's behalf; they act only through moderation actions.
- Every admin Gate-protected write records an `audit_logs` row (blueprint §13).

---

## 5. Testing requirements for authorisation

For every endpoint (from Phase 1): guest → `401`; wrong role → `403`; other supplier's/customer's record → `404`; correct owner → success; staff vs owner differences (once OD-10 is approved); admin actions audited; private fields absent from public and pre-reveal responses (leakage tests, NFR-07); role/membership fields cannot be set through any request payload (mass-assignment tests).

## 6. Open decisions

OD-02 (verification evidence types; no government ID), OD-03 (guest inquiries), OD-10 (staff accounts), OD-14 (review eligibility), OD-15 (lead caps); installation of spatie/laravel-permission (Phase 1 work-package decision).
