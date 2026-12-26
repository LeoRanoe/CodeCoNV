# Progress toward January

The loop updates this file after every item. Statuses: `OPEN`, `DONE`, `BLOCKED`, `WAITING FOR OWNER`. "Fix written" means the code is there and still has to be reviewed and tested.

## State on 24 December

The table under Releases shows what is live. The [release report](january-release-report.md) covers the first releases of 24 December. What is left waits for the owner.

## Start here

| Item | Status | Result and proof |
|---|---|---|
| Build, then run `draft-after-save`, `photo-queue-failure`, `v5-location-area` and `form-layout` | DONE | `draft-after-save` failed before the fix, which is what it had to show. `photo-queue-failure` passed 3 of 3 on the previous build. The zoom check at the end of `v5-location-area` failed there, probably because of the same draft fault. All pass, 24 December 01:03 |
| Compare the form layout with the approved one | DONE | `form-layout.spec.ts` 3 of 3 on the production build, 23 December 20:33: phone, tablet and laptop. Put back: the "Choose from gallery" and "Start over" buttons that had been added to Photos were removed, "Save draft" stays visible while editing, "Photo library" is in the laptop form again as in the approved version (corrected 23:07: it is there for a keyboard and a screen reader, but cannot be seen; see the row about it below), and the HSE incident heading is the approved one. The way the test measures was changed twice (the fixed bar is listed by itself; parts stand in one row when their middles match) and the approved state was recorded again from the same approved commit, `e09e67f`. For HSE and HSE incident on a laptop, "Leave this screen" and "Online" are left out, because nobody could see them in the approved version either |
| Overview: "Start" and "Day not started" showed for a moment on a day that had already started | DONE | Found by `ui-stability-audit` on 23 December 20:54 (6 of 7 sizes failed: 4 on the overview moving while it loads, 2 on the project records not loading within 15 seconds while the computer was at 100%). Fix written: the day state, the Start button and the priority queue wait until the day and the actions are known, and the panels below the day's records wait for those records. To prove on the new build. `ui-stability-audit` passes at every size, 24 December 01:03 |
| Commit the existing work as one starting point | DONE | After the two items above. Branch `release/january-1`, 24 December 01:03 |
| Finish the click-through | DONE | `click-audit`, 24 December 01:37, production build: 31 parts (supervisor, contractor, client), 1633 buttons pressed, none left over, no findings. "Photo library" and "Discard draft" on a laptop wait for the owner, see below |
| Confirm on screen that each report card selects its own forms (audit no. 32) | DONE | `audit-b-screens` presses each card and reads the chosen forms, 23 December |
| PDF of a Form Log: record numbers ran over the date, a status stood as `in_progress`, the checklist read "vRev 1" | DONE | Found by looking at the exported file, 23 December 22:41. Fixed: each column fits its longest word and stored codes are written in words, on the screen too. Unit tests 12 of 12 and a sample PDF looked at. Seen on the build of 23 December 23:26 |
| Form Logs used world time: after 21:00 the file name and the "Today" filter were already on tomorrow | DONE | Fixed with the day on site; also in the backup file name and the weather of a new record. Unit test added. Seen on the build of 23 December 23:26 |
| Drawings: choosing a record under "Not on a drawing yet" changed nothing on the screen, and the list said 12 when there were more | DONE | Fixed: the chosen record is marked, the text says which one the next tap places, and the list shows all. Check added to `media-and-sharing.spec.ts`; still to run on the new build. `media-and-sharing` passes, 24 December 01:03 |
| On a laptop "Photo library" (Photos) and "Discard draft" (Workforce) cannot be seen; on a tablet and a phone they can | WAITING FOR OWNER | The approved laptop layout folds the form heading away and these two buttons with it, already before this release. Showing them puts a row above the form. Measured at 1366, 1024, 820 and 390 px on 23 December. Without it the photo library is reached through Records & Photos. Done now: with the keyboard on such a button it becomes visible |
| An open offline window did not follow a send in the background: it kept saying "waiting to be sent" and had no Remove button | DONE | Fixed: the window follows the same list as the header. `audit-b-records` now opens the window before the connection comes back; still to run on the new build. `audit-b-records` passes, 24 December 01:03 |
| Form Logs: pressing a column heading sorted the list, but nothing showed which column or which way | DONE | Fixed: an arrow stands behind the heading. Seen on the build of 23 December 23:26 |
| An English screen could show a Dutch answer of the server, mostly when a file did not load or upload | DONE | Found by eye on the Drawings screen. 41 answers translated; a new unit test reads every server route and fails on an untranslated one. The shared contractor link stays Dutch by design. The unit test passes, 24 December 01:03 |
| A contractor or client saw the supervisor's screen for a moment after signing in | DONE | Until the rights were known the app showed the supervisor's menu, without write buttons. It now waits with "Opening project". `audit-b-portal-and-drawing` holds the answer back for 2.5 seconds. The test passes, 24 December 01:03 |
| New action: the required "Responsible party" stayed empty when the form opened before the parties had loaded | DONE | The default follows when they arrive. New test in `offline-create-and-sync`. The test passes, 24 December 01:03 |
| Form Logs: the export wrote a date differently from the screen | DONE | Both write "24 Dec 2026, 00:04". Found by EIND-03 in the final check of 24 December. EIND-03 passes, 24 December 01:03 |
| "That project is not available to this account" stood in green | DONE | It is red now, like the other refusals. The colour is the one of the other refusals, 24 December 01:03 |
| Drawings: pins for HSE and form records had no colour | DONE | Each has its own colour, in the legend and on the pins; seen on phone, tablet and laptop, 24 December |
| Remove the temporary test `zz-look.spec.ts` and the worktree `D:/CodeCoNV-baseline` | DONE | The temporary tests are gone, 23 December. The worktrees `D:/CodeCoNV-baseline` and `D:/CodeCoNV-proof` are removed, 24 December, after the final check |
| Offline test on a production build | DONE | `offline-records.spec.ts` and `offline-create-and-sync.spec.ts` pass on the production build, 23 December 20:00 |
| `eslint` error (`leaveEditing`) | DONE | No errors in the changed files |
| Seven failing checks in `rendered-html.test.mjs` | DONE | 87 of 87. The app was right, the checks were out of date |
| Review the changed browser tests | DONE | `role-views`, `day-report-lifecycle`, `notification-destinations`, `v5-location-block`, `v5-photo-record`: all pass on the production build, 23 December |

## Audit items

| No. | Problem | State of the code | Status | Result and proof |
|---|---|---|---|---|
| 1 | Account takeover | Fix written, now in a migration of its own (`202612230002`); the portal rounds are in `202612230003` | DONE | `pin-sign-in.spec.ts` 3 of 3 on the production build, 23 December: contractor and client get in with their PIN, a wrong PIN is refused, and a PIN never opens an account with its own e-mail address. Database tests: 1160 pass |
| 2 | Workforce counts double | Fix written | DONE | `audit-a-forms` passes on the production build, 24 December 01:03 |
| 3 | An inspection gets the previous inspection's signatures | Fix written | DONE | `audit-a-forms` passes on the production build, 24 December 01:03 |
| 4 | The day log of one building overwrites another | Fix written | DONE | `audit-a-forms` passes on the production build, 24 December 01:03 |
| 5 | "Fill in" for one missing building resets the others | Fix written | DONE | Unit test "a workday start for all buildings leaves recorded start checks alone" (`open-work`); the screen itself was not tested separately. 24 December 01:03 |
| 6 | A signature stays under changed text | Fix written | DONE | `audit-a-forms` passes on the production build, 24 December 01:03 |
| 7 | An approved day can still be changed | Fix written; needs a database update. The History download gives the fixed version | DONE | Database test 064 and `day-report-lifecycle`; the screen itself was not tested separately. 24 December 01:03 |
| 8 | Yesterday's report cannot be submitted, approved or signed | Fix written | DONE | `audit-a-truth` passes on the production build, 24 December 01:03 |
| 9 | Pins move | Fix written; old pins cannot be corrected | DONE | Unit test "a pin that is tapped stays" (`drawing-viewport`); the screen itself was not tested separately. 24 December 01:03 |
| 10 | "New" can overwrite an old record | Fix written | DONE | `audit-a-forms` passes on the production build, 24 December 01:03 |
| 11 | Duplicate records after a weak connection or a failed photo upload | Fix written, for the weak connection and for the failed photo | DONE | `audit-a-sync and photo-queue-failure` passes on the production build, 24 December 01:03 |
| 12 | "Send to app" can go to the wrong contractor | Fix written | DONE | `audit-a-forms` passes on the production build, 24 December 01:03 |
| 13 | Auto-save loses most of a form | Fix written | DONE | `audit-a-forms` passes on the production build, 24 December 01:03. A pin on the drawing in a draft is not covered |
| 14 | A failed "Start the workday" empties the form | Fix written | DONE | `audit-a-forms` passes on the production build, 24 December 01:03 |
| 15 | Photos form: | Fix written | DONE | `audit-a-sync` passes on the production build, 24 December 01:03. Covers the photo that stays after leaving the screen |
| 16 | Changing a photo's classification erases its signature | Fix written | DONE | Unit test "editing the classification of a signed photo keeps its sign-off" (`photo-original`); the screen itself was not tested separately. 24 December 01:03 |
| 17 | The X on "Back to the photo" deletes unsaved photos | Fix written | DONE | `audit-a-sync` passes on the production build, 24 December 01:03 |
| 18 | The header says everything is synchronized while records are still waiting on the device | Fix written | DONE | `audit-a-sync` passes on the production build, 24 December 01:03 |
| 19 | "Latest recorded work" and "Recent activity" read an old table, so today's work is missing | Fix written | DONE | Unit test "the overview lists what was recorded on the site day" (`open-work`); the screen itself was not tested separately. 24 December 01:03 |
| 20 | "Pass" can be given while the contractor's evidence failed to load | Fix written; on 23 December the block itself was missing (there was only a warning) and was added | DONE | `audit-a-truth` passes on the production build, 24 December 01:03 |
| 21 | "Documents saved" appears when the upload failed | Fix written | DONE | `audit-a-truth` passes on the production build, 24 December 01:03 |
| 22 | Rapid Verify calls every project PDF "approved", including drafts and old revisions | Fix written | DONE | `audit-a-truth` passes on the production build, 24 December 01:03 |
| 23 | A loading error looks like "nothing here" on the overview, in verification and in the portals | Fix written | DONE | `audit-a-truth` passes on the production build, 24 December 01:03. Overview and verification; the portals are not covered |
| 24 | Refusals show a green tick, and errors disappear after 3 seconds | Fix written | DONE | `audit-a-forms` passes on the production build, 24 December 01:03 |
| 25 | A PIN account that is blocked for good shows as "Active" | Fix written; needs a database update | DONE | Database test 063: ten wrong PINs show as locked, also after the fifteen minutes; the screen itself was not tested separately. 24 December 01:03 |
| 26 | Finished portal requests stay open and turn "Overdue" | Fix written; needs a database update | DONE | Database test 061 and the unit tests of the portals; the screen itself was not tested separately. 24 December 01:03 |
| 27 | Editing an HSE record loses its title and category | Fix written, title and category | DONE | `audit-b-records` passes on the production build, 24 December 01:03 |
| 28 | Deadlines shift by a day when a record is edited | Fix written | DONE | `audit-b-records` passes on the production build, 24 December 01:03. HSE deadline |
| 29 | Inspection photos are lost with "Save draft" or end up in another inspection | Fix written | DONE | `audit-b-records` passes on the production build, 24 December 01:03 |
| 30 | Reports can include records from after the period, or miss the newest signatures | Fix written | DONE | `audit-b-reports-and-forms (unit)` passes on the production build, 24 December 01:03 |
| 31 | Scheduled reports send the standard report instead of the chosen template | Fix written; the delivery reminds you to publish after checking | DONE | Unit test "a template saved in the period builder keeps its form selection when it is scheduled" (`report-v12-audit-g`); the screen itself was not tested separately. 24 December 01:03 |
| 32 | The report cards "Management", "Project", "Complete" and "Visual" change the title but not the contents | Each card selects its own forms | DONE | On the build of 23 December 21:49: Complete selects every form, Management 4, Quality and HSE 5, Visual 3 |
| 33 | Changing someone's access says an invitation was sent | Fix written | DONE | `audit-b-screens` passes on the production build, 24 December 01:03 |
| 34 | "Create report" is two report builders on one page | Stays as it is | DONE | Owner, 23 December: the layout stays |
| 35 | "Review & sign" shows three full forms at once, two of which cannot be used yet | Wording only; showing one form at a time would change the layout | WAITING FOR OWNER | |
| 36 | Start, Day log and Report were icons without a label | Fix written | DONE | `audit-b-screens` passes on the production build, 24 December 01:03. "Day log" and "Report"; "Start" was not on the screen because the day had started |
| 37 | Items on the overview open a general screen, not the record you tapped | Fix written | DONE | `audit-b-records` passes on the production build, 24 December 01:03 |
| 38 | After submitting at the bottom of a form, the error appears out of sight at the top | Fix written; missing fields are named beside the save button | DONE | `audit-b-records` passes on the production build, 24 December 01:03 |
| 39 | In "New action" and "New project", Save can stay grey without saying why | No fault found in the code | DONE | `audit-b-reports-and-forms (unit)` passes on the production build, 24 December 01:03 |
| 40 | On a phone the drawing in a form is very small | Fix written; zoom with two fingers, move with one | DONE | `audit-b-portal-and-drawing` passes on the production build, 24 December 01:03. Two-finger zoom; moving with one finger is not covered |
| 41 | Issue and HSE forms have two "Save draft" buttons | Both buttons save the same draft; removing one would change the layout | WAITING FOR OWNER | |
| 42 | People see buttons the server will refuse | Fix written | DONE | `audit-b-screens` passes on the production build, 24 December 01:03 |
| 43 | A contractor's half-written answer is lost when they close it | Fix written | DONE | `audit-b-portal-and-drawing` passes on the production build, 24 December 01:03 |
| 44 | Document lists stop at 12 items without saying so | Fix written | DONE | `audit-b-screens` passes on the production build, 24 December 01:03 |
| 45 | Attached documents cannot be removed from a form | Fix taken out of release 1: it puts a remove button on each attached file, which is an extra button on a form | WAITING FOR OWNER | May each attached file get a small remove button? Without it, someone who picks the wrong file has to start the form again |
| 46 | A refused offline record stays stuck and cannot be removed | Fix written | DONE | `audit-b-records` passes on the production build, 24 December 01:03 |
| 47 | Dutch and English are mixed, and some database messages are shown as they are | Fix written; about 150 database messages have Dutch text | DONE | Unit test on every server answer and on the database messages (`user-facing-error`); the screen itself was not tested separately. 24 December 01:03 |
| New | After submitting, the next new form opened filled in with the previous record | Fix written in the shared save | DONE | `draft-after-save.spec.ts` passes on the production build of 19:53. It failed before the fix |
| New | HSE on a laptop had invisible buttons that the keyboard could still reach | Fix written | DONE | `form-layout` no longer finds them on a laptop, 24 December 01:03 |

The look of the app (audit section 4) follows part 4 of the loop prompt.

## Accounts and forms

| Item | Status | Result and proof |
|---|---|---|
| Organisation admin, start to finish | DONE | `account-journeys`, 24 December, on a production build: signs in on the screen, opens every module it is offered without an error or a failed server call, signs out |
| Project manager, start to finish | DONE | `account-journeys`, 24 December, on a production build: signs in on the screen, opens every module it is offered without an error or a failed server call, signs out |
| Supervisor, start to finish | DONE | `account-journeys`, 24 December, on a production build: signs in on the screen, opens every module it is offered without an error or a failed server call, signs out |
| Contractor with email | DONE | `account-journeys`, 24 December, on a production build: signs in on the screen, opens every portal section it is offered without an error or a failed server call, signs out |
| Client with email | DONE | `account-journeys`, 24 December, on a production build: signs in on the screen, opens every portal section it is offered without an error or a failed server call, signs out |
| Contractor with PIN | DONE | `account-journeys`, 24 December, on a production build: signs in on the screen, opens every portal section it is offered without an error or a failed server call, signs out. `pin-sign-in`: a wrong PIN is refused, and a PIN never opens an email account |
| Client with PIN | DONE | `account-journeys`, 24 December, on a production build: signs in on the screen, opens every portal section it is offered without an error or a failed server call, signs out. `pin-sign-in`: a wrong PIN is refused, and a PIN never opens an email account |
| Password recovery | DONE | `account-journeys`: request, mail in the local mailbox, new password, old password refused, used link refused |
| Every form, start to finish | DONE | 24 December, build of block 2 on an empty database: `sheet-forms` (12 forms), `v5-photo-record`, `inspection-workflow` and `v5-workforce-incident` fill in, save and read back every form. A finished inspection could not be saved after a correction; fixed, with a test |
| Offline and back online | DONE | 24 December, build of block 2: `offline-records`, `offline-create-and-sync`, `offline-account-isolation`, `offline-app` and `v5-report-offline` pass |

## Look

| Item | Status | Result and proof |
|---|---|---|
| Module icons from ChatGPT | DONE | 15 icons in `apps/web/public/illustrations/modules/` |
| Status stamps, corners, borders, one orange button in Create report | DONE | 24 December, build of block 2: looked at Create report and both portals. One orange button (Download Word), one kind of status stamp. `ui-stability-audit` and the design checks pass |
| Every screen at phone, tablet and laptop size | DONE | `ui-stability-audit` and `responsive-audit` on the block 2 build, 24 December: no overlap, cut-off text or sideways scrolling. Most Dutch screens were also looked at by eye, each in one to three of the sizes |
| Portals, sign-in, error pages, public website | DONE | 24 December: both portals and the sign-in page looked at on a laptop and a phone, good. The not-found and error pages mixed two languages; fixed and live since 24 December. The expired share link stays Dutch on purpose |
| Remove old style rules | DONE | 338 rules for names that no longer exist are gone (block 2). Four checks that looked for such names now check the parts that replaced them |

## Added by the owner on 23 December

| Item | Status | Result and proof |
|---|---|---|
| Visual dashboard, from real records only | DONE | Two charts under the figures: people on site in 14 days and open work by priority, both read from the project's own records. In block 2 |
| One look on every screen | DONE | 24 December: the look of every button, heading, stamp, empty list and message measured on 25 screens. One primary, one secondary and one quiet button; forms and lists share one style. Three things were different and are fixed in block 3: sixteen questions ("Remove?", "Why is this withdrawn?") used the window of the browser, with the site address and buttons in the language of the browser, and now use the window of the app; the weather note was the only round stamp. English dates came in two orders (24 Dec 2026 and 12/24/26) and now read day, month, year everywhere. Lines now only separate the rows of a list or outline a field or button. 30 laptop and 18 phone screens looked at in the final look. Live since 24 December |
| Clear words, one language at a time | DONE | Blocks 2 and 3: statuses, messages, help and hints in the chosen language, one Dutch word per meaning. HSE and Photos count the same in Workspace and in Records & Photos. 24 December: 26 screens read in both languages and compared word by word. Left in English and now Dutch: the report names, the report sections, the title of a Dutch report and the disciplines of the document register. Removing a file from the library had four names and now has one. Still English on purpose: the names of the menus and forms the client approved, the trades from the client's own list and the sign-off codes on the forms. Live since 24 December |
| Public website | DONE | Written in block 3: plain headings, readable type, the real engineering images and search data in the language of the page. Looked at on a laptop, tablet and phone; live since 24 December |

## Automation

| Item | Status | Result and proof |
|---|---|---|
| A1 Reminder for an unfinished day | DONE | Built with migration 202612240001; database test 065: one reminder per day, in the app only, and nobody else can send it |
| A2 Re-inspection after a failed inspection | DONE | 24 December: `inspection-workflow` fails an inspection and starts the re-inspection with checklist, location and classification filled in. Goes live with release 2 |
| A3 No made-up answers at the start of the day | DONE | 24 December: `day-report-lifecycle` opens an empty start form on an unused day and must fill it in. Goes live with release 2 |
| A4 Nightly check | DONE | Built with migration 202612240001; database test 065: finds each kind of fault and stays silent when there is none |
| A5 Failed report delivery tries again | DONE | `report-v12-scheduled-run`: a failed delivery is tried once more in the same run |
| A6 Screen tests on every change | DONE | CI has a second job, "Screens and forms". Its first run on [release 2](https://github.com/LeoRanoe/CodeCoNV/pull/54), 24 December, failed on 7 tests. None was a fault of the app: the project in CI had no floors, so the approved list "Level / floor" was missing, and the overlap check counted records that a scrolling list hides. Both corrected; the second run, 24 December 05:28, passes: every check on that pull request is green |
| A7 Daily summary per contractor | WAITING FOR OWNER | |
| A8 Weekly report as a draft | WAITING FOR OWNER | |
| A9 Files in the backup | WAITING FOR OWNER | |

## Release

| Item | Status | Result and proof |
|---|---|---|
| Full check | DONE | 24 December. GitHub, on an empty database and a production build: every check green, 298 browser tests passed, all 1173 database checks, 510 unit tests. GitHub runs 54 of the 107 test files (55 from [59](https://github.com/LeoRanoe/CodeCoNV/pull/59)); the other 53 ran on the laptop. Four of those are helper scripts, the rest passed except `period-report`, which found that saving the project settings left 3 forms ticked in Reports. Fixed in release 59, and `period-report` now runs on GitHub too. The variants for a phone and a tablet ran on release 59: 38 passed and 2 failed. The contrast test of Actions measured while the screen was still fading in; it now waits, and passed 6 of 6. A Rapid Verify test on the tablet size had one reload cut off; it passed 3 of 3 when repeated. The cause was found on 25 December: the app changes its own address right after the dialog closes, which cancels a reload in the same instant |
| Release report | DONE | [january-release-report.md](january-release-report.md), 24 December |

## Releases

| Release | PR and commit | Migrations | Proof | Checked live |
|---|---|---|---|---|
| Before the first release | `42da1f6` (16 December) | `202612120002` | | 23 December, 19:13: `/api/release` shows `42da1f6470d7`, the sign-in page answers 200. Backups of 23 December, 07:47: three, all verified |
| January release | [55](https://github.com/LeoRanoe/CodeCoNV/pull/55), `429082e`, merged 24 December 10:23. Replaces 53 and 54, both closed | `202612230001`, `202612230002`, `202612230003`, `202612240001`: applied one by one before the merge, 24 December 10:20 to 10:22. Each function is identical to the tested one; no record was changed | All six checks on GitHub green: 184 + 72 browser tests passed, 0 failed, 0 retried. Every test that is skipped in one screen size ran in another. Three verified backups of the same day | 10:27: the deployment succeeded, `/api/release` shows `429082e784f7` and `202612240001`, the sign-in page and the website open on a laptop and a phone without an error, the scheduled jobs refuse a visitor |
| Clear buttons, plain words and calmer screens | [58](https://github.com/LeoRanoe/CodeCoNV/pull/58), `2f90fdd`, merged 24 December 13:58. Contains 57 | None | All eight checks on GitHub green: 292 browser tests passed, 0 failed. Every test that is skipped in one screen size ran in another. One PIN test needed a second try: the test pressed a button after the app had already opened the portal; the test is corrected. Laptop, production build: types, lint, 15 design checks, 509 unit tests, 7 screen tests, every form layout in three sizes, 31 click tests and the changed screens. The click test found one real fault, "Save draft" in Workforce saved without saying so; fixed with a test that fails without it, and everything it touches was run again | 14:01: the deployment succeeded, `/api/release` shows `2f90fdd17f04`, the sign-in page and the website open on a laptop and a phone without an error and without sideways scrolling, the scheduled jobs refuse a visitor |
| Report choice from the project settings | [59](https://github.com/LeoRanoe/CodeCoNV/pull/59), `9fbefc6`, merged 24 December 16:19 | None | All checks on GitHub green: 298 browser tests passed, 0 failed. Three report tests failed on the version before it because of this fault and pass on the fix; a new test saves a choice in the settings and reads it back in Reports. Its first round on GitHub found a second fault: coming back to the settings right after a save showed the old values, and saving again put those back. Laptop, production build: types, lint, unit tests, the report tests, every form layout in three sizes, the click tests of Management and Reports and 7 screen tests. The fault came in with release 55 | 16:21: the deployment succeeded, `/api/release` shows `9fbefc682cf0`, the sign-in page and the website open on a laptop and a phone without an error and without sideways scrolling, the scheduled jobs refuse a visitor |
| Release 8: every function reviewed, new Overview, long lists complete | [61](https://github.com/LeoRanoe/CodeCoNV/pull/61), `5c6272d`, merged 24 December 21:46 | `202612240002` to `202612240006`, one by one, before the merge. The functions and triggers on production are identical to the tested ones; no existing data changed | 10 of 10 checks on GitHub green. Local: overview counts three times in a row, the tablet overview and the click audit passed. A verified backup of the same day existed | Yes, 21:48: deployment succeeded, `/api/release` shows `5c6272d` and schema `202612240006`, `/` and `/supervisie` answer, no page errors on laptop and phone |
| Versions 9 and 10: every screen in plain words, one main action per screen, one chain between client, contractor and project manager | [62](https://github.com/LeoRanoe/CodeCoNV/pull/62), `095e9ed`, merged 25 December 22:03 | `202612240007` to `202612240017`, one by one, before the merge, each compared with the tested one. Afterwards 285 of 287 functions, all 135 access rules and all 211 triggers were identical; the other two differ in comments only, as before. The number of records was the same before and after | 10 of 10 checks on GitHub green on `0a7cbe7`; `main` has the same content. Laptop: 1371 database checks, 500 unit tests, the one PDF test that needs the converter run separately, the checks per role and the browser tests in three sizes. Two form tests differ on the laptop only because of older test data. Walked button by button on laptop and phone: CODECO 3,095 clicks per size, contractor 114 and 160, client 230 and 241, and the missed screens again; faults found were fixed, no open one left. Buttons that delete, send or withdraw were left alone in that walk. Three verified backups of the same day | Yes, 22:05: deployment succeeded, `/api/release` shows `095e9ed` and schema `202612240017`, `/` and `/supervisie` answer 200, no page errors on laptop and phone. Not signed in on production |
| Dashboards, and projects that can be put away | PR 63, merge `257d34d` | `202612250001`: archive, delete and restore a project. `202612250002`: one rule for overdue in the client portal. Applied on production | See the list below | Live since 26-12-2026, 05:46. Checked without signing in: `/api/release` shows this commit and database `202612250002` |
| Start the workday | On branch `fix/start-the-workday`, not live yet | None | The button in the start window is now called "Start the workday" (it was "Start daily report centrally"), and the bar around it is light, because the note in it could hardly be read | Not yet |

### What is in the next release

- The dashboards of CODECO, the contractor and the client show tiles and bars. Every figure comes from the project's own records. The figure tiles on the CODECO dashboard open the list behind them.
- Tabs that are used less sit behind "More". Buttons have an outline, so two buttons next to each other can be told apart.
- "My projects" has a "Manage" menu: rename, archive, delete and restore. Deleting asks for the project name. A deleted project is out of sight and can be restored; nothing is erased. Share links and scheduled reports stay off after a restore.
- "Start the workday" uses the full width of its window. The order of the fields is the same.
- The log of Photos showed a file number under "Thumbnail" and left "Category" empty for photos made with the present form. It now shows the photo and the category. A test covers the category.
- Overdue meant two things: past the exact time on some dashboards, past the day on site on others. Between those moments one project showed 1, 2 and 3 overdue items on three dashboards. Every count now uses the day on site, as the work list already did. The reminders still go out at the exact time.
- The layout of the forms did not change.

Checked on 25 and 26 December, on this computer only:

- Unit tests: 577 passed, 0 failed, 1 skipped. Database tests for the two migrations and the client portal passed.
- Browser tests: projects, photos, portals, sign-off, reports, every button and the screen checks on laptop, phone and tablet passed, except the two below. The button test met one 502 from the local database gateway and passed when repeated.
- `report-templates-v12` needs the example project that GitHub creates, which this computer does not have.
- `period-report` stopped on four test records that contain field names as text (`FUNC-…`, typed during the test of 24 December). Its last checks did not run here.
- `form-layout` differs on this computer because its test project holds a drawing with several revisions.
- These three have to pass on GitHub, on an empty database, before the release goes live.

## Questions for the owner

- The HSE incident form has the heading "HSE observation / issue". "HSE incident registration" would be clearer, but it changes an approved form. The approved heading was put back.
- Choosing a photo from the gallery in a named photo box needs an extra button on the form. On a phone the box opens the camera only.
- Clearing a restored Photos draft in one tap needs an extra button on the form.
- On a laptop the buttons "Photo library" (Photos) and "Discard draft" (Workforce) cannot be seen, in the approved version either. May they be shown at the top right of the form, as on a tablet and a phone?
- Some Form Logs, such as Inspections, show two filters called "Discipline" that look at the same value. May the second one be removed?

- PDF files of the new report templates need a converter service (`REPORT_CONVERTER_URL`). It runs on this computer; whether production has one cannot be seen from here. Without it Word and Excel work, and a PDF says the service is not available. Hosting it costs money.

## Decided by the owner

- 23 December: the layout of the forms stays exactly the same. This also answers question 1 of the audit: the two report builders stay two.
- 24 December, evening: the app is not sent to the client yet. First every function is checked and improved where possible, with the approved layout unchanged. Every gap in the code is closed and everything is tested. A video for the client is made after that, not before.
