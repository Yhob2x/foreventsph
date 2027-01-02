# Remaining risks

Known risks if the release candidate goes online. The open work is in [IMPROVEMENT_BACKLOG.md](IMPROVEMENT_BACKLOG.md).

## Release blockers

| Risk | What can happen | What removes it |
|---|---|---|
| Legal texts are drafts | Personal data is collected without valid consent texts | Approval by a lawyer |
| No mail | Admins cannot reset a password. Suppliers do not hear about inquiries unless they open the site | A mail service, and one test of each notice |
| Outside services never tried live | Sign-in with Google is the only way in for suppliers. If it fails on the real domain, nobody can join | The live checks before anyone is invited |
| No watcher | The site or the nightly backup can fail for days without anyone knowing | An uptime service and an alert for backups |
| No restored backup | A backup that cannot be opened is no backup. Without the key file it cannot be opened at all | One restore on the real server |

## Accepted for an invited beta

| Risk | How likely | What limits it |
|---|---|---|
| First visit takes 3 to 4 seconds on a slow phone (PE-01) | Certain | The layout is stable; pages after the first are quick |
| Search engines see little text before the program runs | Certain | Titles, descriptions and structured data come from the server. Search engines stay out until the owner opens the site to them |
| One bad row stops a daily reminder or expiry job (TE-02) | Low | The admin overview warns when the scheduler stops |
| Real photos behave differently from test pictures | Medium | Start with a few suppliers and watch the failed jobs |
| Not tried with a screen reader, iOS or Android (see ACCESSIBILITY_AUDIT) | Medium | One round before the public launch |
| One developer's knowledge, several agents working side by side | Medium | The handoff file and the automatic tests |
| Photos moved to Google Drive are not in the server backup | Only if Drive is used | Keep the originals on the server, or back up the Drive too |
