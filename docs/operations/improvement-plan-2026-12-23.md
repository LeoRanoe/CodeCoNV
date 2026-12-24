# CODECO Supervisie: improvements before January

This goes with the audit (`usability-audit-2026-12-23.md`), which lists what is broken. This plan covers the look, automation and speed. The layout of the forms stays exactly as the client approved it: same sections, fields, order and columns. Only the finish and the working improve, and an automatic check compares every form with the approved version.

## 1. Why it looks boring

The screenshots of 23 December show the same things on every screen:

- Every part of the app is the same white rounded box: 15 tiles, 5 action counters, 4 management figures, all alike.
- The icons come from a standard library that thousands of apps use. Nothing about them says construction or CODECO.
- Page titles, record numbers and dates have no fixed form, although this app is all about formal records.
- A count of 0 looks as important as a count of 12.
- Empty panels keep their full height. The overview starts with two large empty boxes.
- On a phone, the search text on Workspace is cut off, and the round camera button blends into the white bar on most screens.

## 2. The look

The idea is that the app looks like a **well-made site document**: a drawing title block, a register, a stamped inspection form. That suits the client's work and sets it apart from a standard dashboard.

| # | Change | What stays the same |
|---|---|---|
| L1 | **Own icon set** for the 15 modules, in one drawing style: ink lines with one orange detail. Used on the tiles, form headings and logs. | Names, order, position |
| L2 | **Title block at the top of every page**: title, project, record number, date and status, with fine rules between them, like the corner of a drawing. | Same facts, same place |
| L3 | **Tiles become one sheet** with fine lines between them, in place of 15 loose boxes. | Same 3 columns, or 2 on a phone, and the same order |
| L4 | **Numbers that read as numbers**: larger, aligned figures; zeros step back; overdue stands out. | Same counts |
| L5 | **One stamp style for status**, the same everywhere: Draft, Open, Approved, Signed, Overdue. | Same statuses |
| L6 | **Empty panels on the overview shrink** to one line with the action that fills them. Not in forms. | Same panels and order |
| L7 | **One main button per screen.** All others are quieter. | Same buttons |
| L8 | **Clear feedback**: pressed, saving, saved, signed, waiting on this device. Short and calm, without decorative motion. | Same steps |
| L9 | **Small bars from real data** in the overview panels, such as open against closed. No invented figures. | Same panels |
| L10 | **Same finish** for the portals, sign-in, error pages and public website. No photo behind the sign-in form. | Same content |

Show L1 to L8 on three screens first: Overview, the Issue form and Create report. Apply them everywhere after approval.

### Graphics to make with ChatGPT

1. One sheet with the 15 module icons: Photos, Works ongoing, Works completed, Workforce, Delay report, Issues, HSE, Materials delivery, Inspections, Technical instructions, Change order, NCR, Lessons learned, HSE incident, Agreements made. They must be recognisable at 28 pixels.
2. One sheet with states: no connection, waiting on this device, something went wrong, no access, signed and sent.
3. One sheet for Help: start the day, take a photo, place a pin, sign, make the report.

The five illustrations for empty screens already exist. Keep that style.

## 3. What can be automated

Weather, copying the previous day's workforce, filling in the day log from the day's records, follow-up lists and scheduled reports already exist, so they are not repeated here.

| # | Automation | What it saves | |
|---|---|---|---|
| A1 | **Reminder when a day is not finished.** At the end of the shift, the supervisor gets a message in the app if the start, day log or signature is missing. | Reports that turn out incomplete later | Build |
| A2 | **Failed inspection offers a re-inspection**, with the same location, checklist and contractor filled in. | Typing everything again | Build |
| A3 | **"Start the workday" uses only measured or earlier answers.** Without live weather the field stays empty, not 31°C. | Wrong facts in signed reports | Ask first: question 3 of the audit |
| A4 | **Nightly check** for duplicate records, photos without a record, uploads that are stuck and reports that were not sent. The administrator gets one message, only when something is wrong. | Finding out from the client | Build |
| A5 | **A failed report delivery tries again by itself** soon after, and says so on screen. | Waiting for the next fixed time | Build |
| A6 | **Automatic screen tests on every change**, compared with the approved screenshots. | Clicking through every screen by hand | Build |
| A7 | **One daily summary per contractor** of open and overdue items. | Calling after contractors | Ask first: it sends mail |
| A8 | **Weekly report is ready as a draft** at the end of the week, to check and sign. | Setting up the same report each week | Ask first: choose the day and the recipients |
| A9 | **Photos and documents in the backup.** It now holds only the list of files. | Losing evidence for good | Ask first: storage costs |

"Not present" for A1 and A2 comes from a search of the code. Check once more before building.

## 4. Speed

Measure first, on a phone with a slow connection, and only then change things:

- How long the first load and opening a form take.
- Whether opening one form loads the code of all forms. One file holds more than 7,700 lines of screens.
- How much of the 18,000 lines of styles is still used. Remove what the new look replaces.

## 5. What only you or the client can do

- Approve the three example screens.
- Answer questions 2 to 6 at the end of the audit. Question 1 is settled: the form layout stays.
- Say yes or no to A7, A8 and A9.
- Arrange the items in `production-readiness-checklist.md`: two administrators with two-step sign-in, a sending address for mail, and hosting and database in CODECO's name.
- Give permission for the database updates and for going live.
