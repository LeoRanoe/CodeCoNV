# CODECO Supervisie: audit of 23 December 2026

## Conclusion

The app covers the work, but it is not reliable enough yet. The audit found 75 numbered problems. The most serious ones let someone into another person's account, overwrite or duplicate records, or leave a signature under text it was not written for. Fix those before spending more time on appearance.

The generated look has clear causes: orange used for everything, boxes inside boxes, and several styles for the same thing. All of that can change without touching the form layout the client approved.

**Do not put the current working version live.** It holds fixes for most of these problems, but they are unfinished in places, not reviewed and not tested together.

## How this was checked

- The code was read in six parts: overview and navigation, forms, reports, portals and security, photos and drawings, and visual design. The baseline was commit `e09e67f`.
- Every functional problem was traced in the code. None was reproduced in the running app, so confirm each one while testing its fix.
- The visual part used about 40 existing screenshots, plus a few new ones of the overview, workspace and login screens.
- Nobody tested on a real phone, on a weak connection or against the live database.
- The public website was not audited, apart from the login screen.

**Status words**

| Status | Meaning |
|---|---|
| Fix written | A fix is in the working version. It is not tested. |
| Partly | Some of the fix is there. The rest is named or still has to be checked. |
| Open | Not fixed. |

## 1. Fix first: accounts, lost data and signatures

| # | What goes wrong | Status |
|---|---|---|
| 1 | **Account takeover.** An organisation admin who knows a user's internal ID can attach a PIN to that person's account and sign in as them. The app's own screens do not offer this, but the server allows it. | Fix written; needs a database update |
| 2 | **Workforce counts double.** Changing 4 masons to 4 carpenters stores 8 people. Removed rows come back. | Fix written |
| 3 | **An inspection gets the previous inspection's signatures**, including the contractor's witness. | Fix written |
| 4 | **The day log of one building overwrites another** when you switch building in the form. | Fix written |
| 5 | **"Fill in" for one missing building resets the others.** Their weather, plan and risks are replaced. | Fix written |
| 6 | **A signature stays under changed text** in the day log, including the contractor's signature for a delay. | Fix written |
| 7 | **An approved day can still be changed.** The fixed report and the History download can then differ. | Fix written; needs a database update. The History download gives the fixed version |
| 8 | **Yesterday's report cannot be submitted, approved or signed** after midnight. | Fix written |
| 9 | **Pins move.** A pin placed on a phone shows at another spot on a laptop. | Fix written; old pins cannot be corrected |
| 10 | **"New" can overwrite an old record** after you opened one for editing and cancelled. | Fix written |
| 11 | **Duplicate records after a weak connection or a failed photo upload.** | Partly: the weak-connection part is written; the failed-photo part was not found |
| 12 | **"Send to app" can go to the wrong contractor** when no company is named. | Fix written |
| 13 | **Auto-save loses most of a form.** Specification fields and the drawing pin were not kept. | Fix written |
| 14 | **A failed "Start the workday" empties the form.** | Fix written |
| 15 | **Photos form:** photos disappear when you leave the screen, are filed twice after an error, or get no photo record when linked to an inspection. | Fix written |
| 16 | **Changing a photo's classification erases its signature.** | Fix written |
| 17 | **The X on "Back to the photo" deletes unsaved photos** without asking. | Fix written |

## 2. Fix next: the app says something that is not true

| # | What goes wrong | Status |
|---|---|---|
| 18 | The header says everything is synchronized while records are still waiting on the device. | Fix written |
| 19 | "Latest recorded work" and "Recent activity" read an old table, so today's work is missing. | Fix written |
| 20 | "Pass" can be given while the contractor's evidence failed to load. | Fix written |
| 21 | "Documents saved" appears when the upload failed. | Fix written |
| 22 | Rapid Verify calls every project PDF "approved", including drafts and old revisions. | Fix written |
| 23 | A loading error looks like "nothing here" on the overview, in verification and in the portals. | Fix written |
| 24 | Refusals show a green tick, and errors disappear after 3 seconds. | Fix written |
| 25 | A PIN account that is blocked for good shows as "Active". | Fix written; needs a database update |
| 26 | Finished portal requests stay open and turn "Overdue". | Fix written; needs a database update |
| 27 | Editing an HSE record loses its title and category. | Fix written |
| 28 | Deadlines shift by a day when a record is edited. | Fix written |
| 29 | Inspection photos are lost with "Save draft" or end up in another inspection. | Fix written |
| 30 | Reports can include records from after the period, or miss the newest signatures. | Fix written |
| 31 | Scheduled reports send the standard report instead of the chosen template. | Fix written: saved forms are used, and the delivery reminds you to publish after checking |
| 32 | The report cards "Management", "Project", "Complete" and "Visual" change the title but not the contents. | Fix written: each card selects its own forms |
| 33 | Changing someone's access says an invitation was sent. | Fix written |

## 3. Fix after that: hard to use

| # | What goes wrong | Status |
|---|---|---|
| 34 | "Create report" is two report builders on one page, with two periods and up to five main buttons. | **Open**: changes the layout, so your decision |
| 35 | "Review & sign" shows three full forms at once, two of which cannot be used yet. | Partly: wording only |
| 36 | Start, Day log and Report were icons without a label. | Fix written |
| 37 | Items on the overview open a general screen, not the record you tapped. | Fix written |
| 38 | After submitting at the bottom of a form, the error appears out of sight at the top. | Fix written: the missing fields are named beside the save button |
| 39 | In "New action" and "New project", Save can stay grey without saying why. | No fault found: the button is only grey while it saves, and the errors are listed |
| 40 | On a phone the drawing in a form is very small. | Fix written: zoom with two fingers, move with one |
| 41 | Issue and HSE forms have two "Save draft" buttons. | Partly: both now save the same draft |
| 42 | People see buttons the server will refuse. | Fix written |
| 43 | A contractor's half-written answer is lost when they close it. | Fix written |
| 44 | Document lists stop at 12 items without saying so. | Fix written |
| 45 | Attached documents cannot be removed from a form. | Fix written |
| 46 | A refused offline record stays stuck and cannot be removed. | Fix written |
| 47 | Dutch and English are mixed, and some database messages are shown as they are. | Fix written: about 150 database messages now have Dutch text |

The remaining points are smaller: dates that run ahead after 21:00, a pin that moves when tapped, photos uploaded twice, a Word download that depends on the PDF service, and similar. Most have a written fix.

## 4. Why it looks vibe coded

| Cause | Where | Status |
|---|---|---|
| Orange on numbers, title boxes, signature boxes, tags and icons, so the real main button does not stand out | All forms | Written |
| Boxes inside boxes, up to four deep | Forms, overview, Records & Photos | Partly |
| Green blocks and labels, though green should mean "done" | Weather panel, "Auto" tags | Written |
| Two different styles for a selected option | Issue form | Written |
| Large rounded corners on everything | Whole app | Written |
| Placeholder text too pale to read | All forms | Written |
| Zeros as prominent as real counts | Workspace | Partly |
| Page titles, borders and label weights that differ per screen | Whole app | Partly |
| A warning triangle as the icon for drawings | Workspace | Open |
| Two orange buttons side by side ("Download Word" and "PDF") | Create report | Open |
| Years of styles stacked on each other, so new rules often lose to old ones | Style files | Open |

The photo I had placed behind the login form is removed.

Before going further, check one thing with the client: the forms follow their mockups, and the audit did not establish whether they asked for the orange itself.

**Advice for the redesign:** settle the look on three screens first (Overview, Issue form and Create report), approve those, and only then apply it everywhere. Earlier rounds changed all screens at once, which is how the styles piled up.

## 5. What works

Reading the code turned up no problems in these parts:

- Email sign-in, password recovery and separation of accounts on one device.
- Access rules for uploads, downloads and external share links.
- Fixed report versions cannot be changed once made.
- Records made offline are kept per account and labelled as waiting.
- Backups are read back and checked. They hold the list of photos and documents, not the files themselves.
- The 360° viewer, sketch pad, dictation and signature pad.

## 6. Plan

1. **Close the account problem (1).** Review and test this fix on its own, then put it live first.
2. **Finish and test section 1**, one problem at a time, in the local test version.
3. **Check the existing live data** for wrong headcounts, copied signatures, duplicate records and misplaced pins. The fixes do not repair old records.
4. **Finish section 2**, then run the full test suite.
5. **Design three screens**, get approval, then apply the look everywhere, including the public website.
6. **Section 3**, starting with the report page if you approve that change.

The working version contains three database updates: `202612230001` (approved days), `202612230002` (PIN accounts) and `202612230003` (portal rounds). They must be tested locally before they go to the live database.

## 7. Decisions for you or the client

1. May "Create report" become one builder? This changes the layout.
2. Did the client ask for orange in the forms?
3. "Start the workday" fills in answers such as "31°C" and "concrete work: yes" beforehand. Should these start empty?
4. May a report be approved without a comment?
5. May photos be added to the library without a signature?
6. Should the four report cards that only change the title (32) be removed or made to work?
