# Release notes

## 2026-12-23: release candidate

**Stage:** Phases 0 to 3 are code complete. foreventsPh is **not launched**: the items under "Before launch" are open.

### For customers
- Home shows work from many suppliers: everyone's newest photo first, then everyone's second newest.
- Search understands everyday English and Filipino words, events, towns and business names.
- Budget and guest filters compare the right category, and multiply prices per head by the guests.
- Old profile links keep working. The inquiry form keeps what was typed.

### For suppliers
- Twelve categories with their own details and five profile layouts, now including Souvenirs & Giveaways.
- The dashboard shows real next steps and plan limits. The review page lists what is missing.
- Photos up to 50 MB, with previews and retry. Forms ask before discarding typed text.
- A new proposal is possible after the last one expired, while the request is open.

### For admins
- Find, suspend and reinstate users. Remove and restore photos. The audit log names what each entry is about.

### To update an existing installation
1. Back up the database.
2. `composer install`, `npm ci`, `npm run build`
3. `php artisan migrate` (without it, photos over 10 MB fail)
4. `php artisan db:seed --class=SupplierCategorySeeder`, then `php artisan db:seed --class=CategoryAttributeSeeder` (they only add missing rows)

### Before launch
- Final Terms and Privacy, and a privacy contact (OD-11)
- Email provider (OD-16); domain and hosting (OD-01, OD-09); final logo (OD-13)
- A check with real suppliers and customers. All tests use synthetic data
- Real Google sign-in, Messenger, iPhone and Android browsers, and many visitors at once are untested

### Not in this release
- Paid plans, payments and admin subscription management (Phase 4, OD-04 to OD-07). The free plan's limits are enforced.
- Known minor issues: `docs/audit/AUDIT_REPORT.md`, "Release round".
