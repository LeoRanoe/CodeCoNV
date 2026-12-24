# January release report

State: draft of 24 December. The releases are not live yet and the complete test suite still has to run. Until both are done, the app is not ready.

## What the three releases contain

| Release | Content | Database |
|---|---|---|
| 1 | The work up to 23 December, taking over an account with a PIN, and the corrections from the audit | 202612230001, 202612230002, 202612230003 |
| 2 | Charts on the Overview, one look for buttons and status stamps, one Dutch word per meaning, a reminder for an unfinished day, a nightly check of the data | 202612240001 |
| 3 | The public website, the last wording, and every question in a window of the app instead of the browser | None |

None of the migrations deletes or overwrites existing records. The forms keep the layout the client approved: a test compares every form with it on a phone, a tablet and a laptop.

Proof for each item is in [the progress file](january-progress.md).

## What the owner has to decide

These are extra buttons or changes to an approved layout, so nothing was changed.

1. **Attached files.** May each attached file get a small remove button? Now someone who picks the wrong file has to start the form again.
2. **Review & sign.** It shows three full forms at once, and two of them cannot be used yet. May it show one at a time?
3. **Save draft.** The Issue and HSE forms have two of these buttons, and both save the same draft. May one go?
4. **Photos on a laptop.** "Photo library" (Photos) and "Discard draft" (Workforce) cannot be seen on a laptop, only on a tablet and a phone. Showing them adds a row above the form.
5. **Photos form.** May it get a button to choose from the gallery, and one to start the draft over?
6. **HSE incident.** May the heading of the form change? The approved one is kept for now.
7. **Form Logs.** There are two filters called "Discipline". May one go or get another name?
8. **New automation.** Do you want a daily summary per contractor, the weekly report as a ready draft, and the files themselves in the backup? The backup now holds the records and only a list of the files; adding the files costs storage.

## What the owner has to do

1. **PDF reports in production.** These need a converter service that costs money every month. Without it, reports can be downloaded as Word and Excel.
2. **Try the first day** with one supervisor and one contractor on their own phones before everyone starts.
