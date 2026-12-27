# Security risk register

2026-12-26, updated 2026-12-28 (`PRE_LAUNCH_SECURITY_AUDIT.md`). "Accepted" is used only where the owner already decided it. Everything else is open.

| ID | Risk | Level | Status | What reduces it, or what is needed |
|---|---|---|---|---|
| R-01 | Parallel requests on real MySQL | Medium | TESTED 2026-12-28 | Checkout, confirm, withdraw, refund, trial, featured week, job applications, offers and acceptance were sent at the same moment on MySQL 8.0.46. Nothing was counted twice |
| R-02 | Production server: HTTPS, proxies, file access, backups, alerts | Medium | NOT TESTED | No hosting yet. Follow section 6 of the report |
| R-03 | A payment is confirmed that never arrived | Medium | Open | Confirmation is by hand. The admin must look in GCash or the bank, not only at the reference |
| R-04 | Plain admins sign in with a password only | Medium | RISK ACCEPTED | Owner decision 2026-12-22. They can confirm payments and read contact details, so the code step for all admins is worth another look |
| R-05 | Many tries at the same instant can pass the sign-in limit by a few | Low | Open | The limit counts after each answer. The address limit and slow password check keep it small |
| R-06 | BR-232 says a payment reference can be confirmed only once; the app only warns | Low | Owner decision needed | Different banks can use the same number, so the warning may be right. Then change the rule |
| R-07 | The inquiry answer tells the sender that the spam filter noticed (`spam_flagged`) | Low | Owner decision needed | Already question Q-1. The page uses it to explain what happened to a real customer |
| R-08 | Suspended businesses can still save replies, invite staff and accept credits | Low | Owner decision needed | None of it is public. `EveryRouteOwnershipTest` pins the list |
| R-09 | A supplier can close unanswered inquiries as spam and keep a good response rate | Low | RISK ACCEPTED | BR-275 |
| R-10 | Documents of a plan are not scanned for viruses | Low | Open | Download only, never opened by the site, only for editors of the plan |
| R-11 | Passwords are not compared with known leaks | Low | Open | KI-009, an external service that needs approval |
| R-12 | A reference with fewer than 8 digits and other words around it is not matched | Low | Open | Real GCash and bank numbers are longer. The admin still sees both |
| R-13 | A second free trial with a second Google account and business | Low | Open | Each business needs an admin before it is public |
| R-14 | Inline styles are allowed by the content policy | Low | Open | Needed by React, Radix and the Google button. Scripts stay limited to this site and Google |
| R-15 | Contact details are readable text in the database and in backups | Low | Owner decision needed | Encrypt the server disk and the backups. Encrypting columns would break admin search |
| R-16 | A visitor of the help chat can enter the email address of somebody else, who then gets the admin's answer | Low | Open | One answer at a time, written by an admin; the form has a limit |
| R-17 | No CAPTCHA: many addresses at once could send unwanted inquiries | Low | Owner decision needed | An external service. Limits and spam flags are in place |
