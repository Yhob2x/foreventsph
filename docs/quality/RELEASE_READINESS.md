# Release readiness

**Decision, 2 January 2027: the code is a release candidate. The launch is NO-GO** until the open items below are done. None of them can be finished by writing code.

[x] proved · [ ] open · the person in brackets has to act

### A. Product
- [x] All critical journeys pass in the browser tests, desktop and phone
- [x] No P0 or P1 is open in the code
- [ ] The whole loop shown with real, approved suppliers (owner, CLAUDE.md rule 10)

### B. Technical documents
- [x] Set-up, deploy, backup and restore: `infrastructure/README.md`, `docs/DEPLOYMENT.md`
- [x] Changelog, API document and handoff are up to date

### C. Environment
- [x] Example of the live settings without secrets: `infrastructure/deploy/production.env.example`
- [ ] Live settings filled in, all keys new, kept in a password manager (owner)
- [ ] `php artisan deploy:check` passes on the server

### D. Database and migrations
- [x] All migrations run from empty on SQLite and MySQL 8.0.46
- [x] WP-9.55 adds one index and changes no record
- [ ] Backup, then `php artisan migrate` on the owner's database (owner)

### E. Hosting
- [x] Scripts for an Ubuntu 24.04 server, built and tested by the GitHub check "Server setup"
- [ ] Server chosen and paid (owner, OD-09)

### F. Domain and SSL
- [x] Nginx files and automatic certificate are in the set-up script
- [ ] Domain bought and pointed to the server (owner, OD-01)
- [ ] HTTPS works, HTTP redirects

### G. Mail
- [x] All notices are written and tested against the log
- [ ] Mail service, SPF, DKIM and DMARC (owner, OD-16)
- [ ] Password reset and one notice arrive in Gmail and Yahoo

### H. Storage
- [x] Originals and proof are private; public photos are web copies without location data
- [ ] Google Drive connected and tried, if photos move there (owner, ADR-0010)

### I. Backup and recovery
- [x] Encrypted nightly backup and a restore test exist as scripts
- [ ] First backup made, copied outside the server, and restored once (owner)

### J. Monitoring and logs
- [x] Health address `/api/v1/health`, warning on the admin overview when queue or scheduler stop
- [ ] A watcher that emails when the site is down or a backup failed (owner, OD-12)

### K. Security
- [x] No finding of P2 or above is open in the code; no advisory in packages that go live
- [x] Second factor for super admins; the owner decided not to require it of other admins
- [ ] The visitor's real address reaches the application on the server, or all address limits are wrong

### L. Privacy and legal
- [x] No government ID is collected; old personal data is erased on a schedule
- [ ] Terms, Privacy Notice and consent texts approved (owner and lawyer, OD-11)

### M. Subscriptions and payment
- [x] Manual payments, refunds and grace days pass their tests
- [ ] Terms of paid plans, receipts and tax settled (owner, lawyer, accountant)
- [ ] One small real payment made, confirmed and refunded (owner)
- [ ] No payment gateway is connected (OD-06). Pro stays unsold until this section is done

### N. Regression and going back
- [x] Final results: [REGRESSION_REPORT.md](REGRESSION_REPORT.md)
- [x] Going back: `sudo foreventsph-deploy --rollback`. The database stays as it is, and the older version works with the new index
- [ ] Going back tried once on the real server

## Order of work for the owner

1. Do the owner checks in `progress/HANDOFF.md`, steps 0z67 and 0z68.
2. Buy the server and the domain, and choose the mail service. Send the legal texts to the lawyer at the same time.
3. Follow `infrastructure/README.md` from top to bottom.
4. Do the live checks in `docs/pre-launch-audit/13_LAUNCH_READINESS_CHECKLIST.md`.
5. Start with a small group of invited suppliers in Kabankalan on the Free plan.
