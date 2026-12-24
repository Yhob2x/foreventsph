# foreventsPh — Event Planner UX/UI Audit (WP-6.1)

**Date:** 2026-12-25 · **Branch:** `event-planner`.
**Method:** a reviewer who did not build the feature used every planner screen in a real browser (Microsoft Edge through Playwright) at 1440, 768 and 360 px, with synthetic data on a throwaway database. Findings were reproduced or measured, then fixed by the author.

**Result: no critical finding, 1 high, 8 medium, 17 low.** All are fixed; section 3 lists smaller notes that stay as they are.

## 1. Findings and fixes

| # | Sev. | Screen | Issue | Fix |
|---|---|---|---|---|
| 1 | High | Checklist, Timeline, Suppliers, People | Ticking or moving by keyboard lost the place, and quick ticks were dropped, because controls were disabled while saving | Controls stay enabled. Ticks and choices show at once and queue up; a failed one goes back. Moving an entry works one step at a time |
| 2 | Medium | Checklist, Overview | Starter tasks past their lead time were all due today, so a new plan was "overdue" the next day | Tasks that are already late are due in a week, or on the event if that is sooner. Other dates stay as they are |
| 3 | Medium | Share | A double click sent two versions | Sent once; the server also keeps one waiting version of the same content |
| 4 | Medium | Share | "Withdraw from review" talked about stopping a link | Own dialog and message |
| 5 | Medium | Suppliers, 360 | The comparison opened off screen | A button that stays in view leads to it |
| 6 | Medium | Inspiration, 360 | Long ideas were cut off | The card grows |
| 7 | Medium | Forms and dialogs | After a refused save the keyboard focus was lost | Focus goes to the first wrong box |
| 8 | Medium | Two tabs | Editing a deleted entry gave a technical error and left it in the list | Plain message, and the list reloads |
| 9 | Medium | Header, 360 and 768 | No way to the planner | "Event planner" in the bar from 640 px and in the phone menu. "About" is in the bar from 1024 px, and below that in the footer and in the menus of guests on phones and of signed-in people. Suppliers keep "About" and get "Event planner" from 1024 px, because their bar has no room for both |
| 10 | Low | Use this plan | Back after copying offered the same copy again | Back goes to the page before |
| 11, 12 | Low | New plan, Settings | Typed values were lost without a warning | The site's usual question before leaving |
| 13 | Low | Settings, Budget | Technical validation messages | Plain messages |
| 14 | Low | Share | Contact details were refused only after agreeing | The preview says so |
| 15, 16 | Low | Share | Focus and heading order around the preview | Focus goes to the preview heading; order corrected |
| 17 | Low | Share | The reason for a take-down was not shown | Shown (new column `hidden_reason`) |
| 18 | Low | Admin | Waiting plans showed "Not shared" only | "Waiting for review" is shown too |
| 19 | Low | After copying | Spoke of amounts when none were shared | Text depends on the amounts |
| 20 | Low | Budget, 360 | Large amounts broke inside the number | One column below 420 px |
| 21 | Low | Inspiration | "Photo by" and "Edit" overlapped | On their own lines |
| 22, 23 | Low | Discover | Cut-off filter text; no hint for a reversed guest range | "All of Negros"; hint and a clear button |
| 24 | Low | All | Two date formats | `25 Dec 2026` everywhere |
| 25 | Low | Suppliers | Focus sometimes lost after removing | Checked again after the dialog closes |
| 26 | Low | Wording | "a photo" in quotes, label "They", "Refresh" after a refresh | Reworded |

### Check of the fixes

A third reviewer, who wrote neither the feature nor the fixes, read the fixes and tried them. No critical or high defect. Fixed after that review:

| Sev. | Issue | Fix |
|---|---|---|
| Medium | The rule of row 2 also moved dates that were not late: with an event in 5 days, the rehearsal moved from the day before to the day itself | Only dates before today move |
| Medium | When one quick tick failed while another waited, a slow reload could show the second as not done, although it was saved | No reload while more changes wait; the next answer has the whole plan |
| Low | After a refused invite or publish the keyboard focus was lost; sending again moved it to the preview | Focus stays on the button or goes to the wrong box |
| Low | Withdrawing a new version of a plan that was taken down talked about a link | The "Withdraw from review" dialog; no button when there is nothing to stop |
| Low | Signed-in customers did not find "About" in the menu between 640 and 1023 px | It is there up to 1024 px |

## 2. Checked and good

No sideways overflow at the three widths, also with 150-character titles and large amounts. One `h1` for each page, no unnamed controls. Measured text contrast is at least 4.5:1. Dialogs trap Tab, close with Escape and give the focus back. Loading, empty and error states with "Try again". Viewer, editor and owner see the right controls. "Selected" is explained as not a booking; the paid place is labelled and stands apart.

## 3. Known and left as is

- Supplier names in a plan are links of 24 px height (guideline: 44); the photo strip and buttons beside them are larger targets.
- Clicking outside an item dialog closes it without asking.
- "Add to plan" lists the 20 plans changed last.
- Closing the browser tab within the moment that quick ticks are still being saved loses the ticks not sent yet.
- Moving an entry waits for the move before it.

## 4. Not checked

A real screen reader, a real phone, Safari, Firefox, and the Google sign-in round trip.
