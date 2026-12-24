# CODECO Supervisie: audit report, 23 December 2026

## Conclusion

The app is not ready to go live yet. The code audit found 75 problems. Most now have a fix, but only some of those fixes have been proven in the running app. Nothing is committed, and the live app has not been changed.

The click-through is not complete. It pressed 734 buttons, with no crash, no refused request and no wrong text such as "undefined". Another 327 buttons were found but not pressed, because each screen got a fixed amount of time. Reports had no clicks, and the contractor account has no result.

## Most serious faults

| Fault | What a user would see | Where it stands |
|---|---|---|
| Account takeover through PIN sign-in | An organisation admin could sign in as someone else | Fixed; database test passes. Needs a database update and a test in the browser |
| The next issue opens filled in with the previous one | Sending it again makes a duplicate | Fixed today. The new test showed the fault, but has not run on the new build yet |
| A photo that cannot be stored makes a second record | Two records for one issue | Fixed and proven in Issues, HSE and Works ongoing |
| An approved day could still be changed | The signed report and the app differ | Fixed; database test passes. Needs a database update |
| Signatures under text that was changed later | A signature for something nobody agreed to | Fix written, not proven on screen |
| Workforce counted double | 8 people instead of 4 | Fix written, not proven on screen |
| Management crashed when opened | An error page | Fixed; the screen test passes |

The full list of 47 separate items is in `usability-audit-2026-12-23.md`. The remaining problems are smaller.

## Tested today

| Check | Result |
|---|---|
| Screens at phone, tablet and laptop size | 81 of 81 without overlapping, cut-off or shifting parts. This was before the latest style changes, so it has to run again |
| Click-through | 734 pressed, 327 not reached |
| Browser flows, laptop size | 46 of 48 passed, 1 skipped. The failed offline test needs a production build and still has to run on one |
| Database tests for the two updates | 44 of 44 |
| Page checks (`rendered-html`) | 87 of 87. Seven of these had been failing; the app was right and the checks were out of date |
| Unit tests | 412 passed, 11 skipped, earlier today. 68 of 68 in the parts changed since |

## Not tested

- The latest build. Video renders and tests from other projects filled the computer's memory, so the build is still waiting.
- The approved form layout against the current version.
- The rest of Reports, the portals, Management, Rapid Verify, Project Documents and a few forms.
- PIN sign-in in the browser, and photo and drawing flows.
- Flows on phone and tablet.
- A real phone, a weak connection, and real mail.
- The complete test suite.

## The look

Done: 15 module icons in one drawing style, one stamp style for status, 6 px corners on controls, quieter borders, orange kept for the main button, and one orange button in Create report. The form layout was not changed on purpose. The comparison with the approved layout still has to confirm that.

Still to do: look at every screen, the portals, sign-in, the error pages and the public website after these changes. The styles also need cleaning up, because old rules still work against new ones.

## Before going live

1. Finish the click-through and fix what it finds.
2. Prove the serious fixes above on screen.
3. Run the complete test suite once on a production build.
4. Owner: give permission for the two database updates and for going live.
5. Owner: arrange two administrators with two-step sign-in, a sending address for mail, and hosting and database in CODECO's name.
6. Owner: say yes or no to the daily summary for contractors, the weekly draft report, and photos in the backup. The first sends mail, the second needs a day and recipients, and the third costs storage.

`january-loop-prompt.md` works through steps 1 to 3.
