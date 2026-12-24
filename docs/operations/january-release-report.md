# January release report

State: 24 December, 16:21. Three releases are live and the full check is done.

## What is live

The first release went live at 10:23: https://github.com/LeoRanoe/CodeCoNV/pull/55.

- **Accounts and records.** A PIN can no longer be attached to the account of someone who signs in with an email address. Once a day report is approved, the day log behind it changes only after the report is opened for a new version.
- **Overview.** Charts made only from the records of the project, next to the figures they explain.
- **One look and one language.** Buttons, status stamps, lists and messages are the same on every screen. English screens are English and Dutch screens are Dutch, with one word per meaning.
- **Automation.** A reminder for a day that was not finished, and a nightly check of the data.
- **Public website.** Plain headings, readable type, and only facts and pictures that were already there.

The database got four migrations: 202612230001, 202612230002, 202612230003 and 202612240001. None of them deletes or overwrites existing records, and there were three checked backups from the same day.

The forms keep the layout the client approved: a test compares every form with it on a phone, a tablet and a laptop.

The second release went live at 14:01: https://github.com/LeoRanoe/CodeCoNV/pull/58. It changes the look and the words, not the database.

- **Buttons.** Buttons that differ now look different: every button with words has an icon, a page has at most one orange main button, and removing is always red. Panels have one clear title, and jargon is replaced by plain words.
- **Fewer lines.** Panels, titles and figures no longer have lines around them; a line only separates the rows of a list or outlines a field or button.
- **Save draft in Workforce.** It saved the draft without saying so. It now says that the draft was saved, or that it was not.

The third release went live at 16:21: https://github.com/LeoRanoe/CodeCoNV/pull/59. After someone saved the project settings, Reports opened with only 3 forms ticked and Photos could not be chosen. That fault came in with the first release. Reports now opens with the forms saved under "Client report sections", and the settings show that choice again. No records were lost. Coming back to the settings right after a save now shows the new values.

After each release, the deployment, the version address, the sign-in page and the website were checked on a laptop and a phone. Nobody signed in to production, so the screens behind the sign-in were checked on the test systems only.

## What was tested

GitHub builds every change on an empty database and runs the database tests, 510 unit tests and 298 browser tests. Those cover every form, pressing the buttons on every screen for each role, working offline, signing, reports and the approved form layout. The browser tests GitHub does not run ran on a laptop. The phone and tablet variants ran as well. One of those tests, Rapid Verify on a tablet, had a page reload cut off once. It passed three times in a row after that, and the cause was not found.

One limit: the tests use sample projects and a local copy of the services. Real phones on a real site have not been tried yet.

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
8. **Public website.** Do you want a Dutch version? It is in English only.
9. **Code on GitHub.** The repository is public, so anyone can read the code. Should it be private?
10. **New automation.** Do you want a daily summary per contractor, the weekly report as a ready draft, and the files themselves in the backup? The backup now holds the records and only a list of the files; adding the files costs storage.

## What the owner has to do

1. **PDF reports in production.** These need a converter service that costs money every month. Without it, reports can be downloaded as Word and Excel.
2. **Try the first day** with one supervisor and one contractor on their own phones before everyone starts.
