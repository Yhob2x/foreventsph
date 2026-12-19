# foreventsPh — Privacy and Data Retention

| | |
|---|---|
| Status | Draft. **Retention periods are proposals; legal review is TBD** |
| Source | [`MASTER_BLUEPRINT.md`](../MASTER_BLUEPRINT.md) §14 (Philippine Data Privacy Act, RA 10173). **The blueprint governs.** |
| Related | [`SECURITY_GUIDELINES.md`](SECURITY_GUIDELINES.md) (controls, breach procedure), [`DATABASE_DESIGN.md`](DATABASE_DESIGN.md) |

## 1. Principles [C]

Transparency, legitimate purpose, proportionality (collect only what is needed), security of personal data, and respect for data-subject rights.

## 2. Personal data inventory and retention [R]

| Data | Purpose | Retention (proposed) |
|---|---|---|
| Customer name, email, mobile | Account, inquiries, notifications | Account lifetime + 30 days after a deletion request |
| Event details | Matching, proposals | 12 months after the event date, then anonymized |
| Supplier owner contact | Account, verification, billing | Account lifetime; billing records per BIR requirements |
| Verification evidence (proof of business activity) | Verification | Deleted 90 days after the decision unless disputed |
| IP addresses (raw) | Security, rate limiting | ≤ 30 days in logs. Analytics store hashed or truncated values only |
| Analytics events | Aggregate supplier stats | Raw events 90 days, then rollups only |

## 3. Rules

- Customer contact details and event details are **never public** [C].
- Sharing with suppliers follows explicit consent captured at submission, stored with a timestamp and the consent-text version [C]. Customer contact is revealed only per `MASTER_BLUEPRINT.md` §8.5.
- **No PhilSys or government-ID collection** for supplier verification [R] (OD-02).
- Data-subject rights: access, correction, deletion and data export via account settings plus a privacy contact address [R].
- A privacy notice and terms are published **before** any real personal data is collected [R].
- Breach notification to the NPC within 72 hours, per `SECURITY_GUIDELINES.md` [R].
- Data Protection Officer contact: **TBD** (OD-11).

## 4. Implementation status (2026-12-19)

Nothing personal is collected yet. No real users, no forms, and no retention jobs exist. Retention jobs (scheduled pruning and anonymization) are designed with the Phase 1–2 migrations and need owner and legal approval.
