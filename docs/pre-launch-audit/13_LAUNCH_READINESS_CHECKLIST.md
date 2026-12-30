# 13. Launch readiness checklist

> **Update, 30 December 2026 (WP-9.33):** the remaining findings that code can fix were handled. See [document 15](15_REMEDIATION_REPORT_2.md) for each one, and for what was left and why.

> **Update, 30 December 2026 (WP-9.32):** the product items below were updated. The original finding stays below as it was written. See [document 14](14_REMEDIATION_REPORT.md).

Ticked items were proved in this audit. Everything else is open.

## Product

- [x] All PHP tests pass on SQLite and on MySQL 8
- [x] All frontend tests, type check and production build pass
- [x] All browser journeys pass on desktop and phone sizes (three results needed a longer limit or a wait; document 10)
- [x] No page scrolls sideways from 375 px up
- [x] No critical finding is open
- [x] Inquiry limit changed (H-06)
- [x] Duplicate inquiries prevented (M-01)
- [x] Full browser suite passes again after these changes, unchanged and on an idle computer

## Legal and trust

- [x] No invented reviews, ratings or statistics
- [x] Paid places are labelled and do not change normal results
- [x] No government ID is collected
- [ ] Terms, privacy notice and consent texts approved by a lawyer (H-01)
- [x] The draft privacy notice describes event requests and the missing items (H-03, M-08); a lawyer must still approve it
- [x] Privacy contact published (`foreventsph@gmail.com`)
- [ ] Data protection registration duties checked with the lawyer

## Server

- [ ] Hosting and domain chosen (H-04)
- [ ] HTTPS works and plain HTTP redirects
- [ ] Debug mode off; `.env` not reachable; PHP version hidden
- [ ] Compression on for scripts, styles and JSON
- [ ] New production credentials, not copied from development
- [ ] `php artisan deploy:check` passes
- [ ] Queue worker and scheduler run, and the admin overview shows no warning
- [ ] The visitor's real address reaches the application, otherwise every address limit is wrong
- [ ] Daily backup of database and files
- [ ] One backup restored as a test
- [ ] Alerts for errors and downtime (OD-12)

## Accounts and mail

- [ ] Google sign-in works on the real domain, for a customer and a supplier
- [ ] Super admin created, with second factor and recovery codes stored safely
- [ ] SPF, DKIM and DMARC set
- [ ] Admin password reset arrives
- [ ] Each kind of notice email arrives in Gmail and Yahoo

## Try it once on the real server

- [ ] A supplier registers, uploads real photos and is published
- [ ] A guest on mobile data sends an inquiry and opens Messenger
- [ ] The supplier gets the notice and answers
- [ ] A customer asks for offers, gets one and accepts it
- [ ] An admin hides a photo and handles a report
- [ ] A test account is deleted and its data export is correct

## Before Pro is sold

- [ ] Paid-plan terms approved and published (H-02; the draft is written)
- [x] M-02, M-04 and M-09 fixed (document 15)
- [ ] M-03 decided: how long receipts are kept (needs the accountant)
- [ ] GCash QR code shows the right account name
- [ ] One small real payment made, confirmed and refunded by the owner
- [ ] Accountant has answered on receipts and tax (BR-234)

## Go or no-go

| Launch | Now | Needed |
|---|---|---|
| Invited beta, Free plan | No-go | The five conditions in document 01 |
| Selling Pro | No-go | The section above |
| Public launch | No-go | A finished beta and stage 4 in document 12 |
