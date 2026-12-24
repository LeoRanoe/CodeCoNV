# Loop prompt: CODECO Supervisie ready for January

## Start it

Open a new session in the folder `D:/CodeCoNV-oplevering` and paste this:

```
/loop Read docs/operations/january-loop-prompt.md and docs/operations/january-progress.md. Do the next open item from start to finish, following every rule in the prompt. Work alone: no subagents and no workflows. Ask no questions. Record the result in january-progress.md. Stop the loop when the section "When to stop" applies.
```

Run it in one session at a time. Two sessions in this folder overwrite each other's work.

## Goal

The app goes into production in January 2027. Every function, account type and form must demonstrably work, and the app must look like a finished product.

## Fixed rules

1. **No subagents.** Do not use the Agent or Workflow tool, and do not start other sessions. Do not use a skill or command that starts agents, such as a swarm, deep research, or a code review at `max` or `ultra`. If a skill tells you to start an agent, do that part yourself or skip it.
2. **The layout of the forms stays exactly the same.** Improve how they look and work, never how they are arranged. This goes above every design idea, skill or plan.
   - Do not move, add, remove, merge, split, rename or hide a section, field, button or signature box. Keep the order, the columns and which fields are required.
   - Keep the menus, the module names and the order of panels and tiles on the other screens too.
   - You may change colour, type, lines, icons, spacing inside a component, feedback, help text, speed, and whatever does not work.
   - If a fix needs a layout change, do not make it. Mark the item `WAITING FOR OWNER` and say why in one sentence.
3. **Never touch production.** `apps/web/.env` points at the live database and file store. Test only against `127.0.0.1:56321` and the fake file store, and check the address before every seed, reset or test.
4. **Do not push, merge, deploy, send real mail or run production migrations.** Commit locally after each finished item. Leave out `tmp/`, `apps/web/1/` and `docs/operations/client-spec-audit/v5-mockup-captures/`.
5. **Ask no questions.** Choose the sensible option and write it down. Only these wait for the owner: layout changes, anything that sends mail, anything that costs money, and everything in rule 4.
6. **Be honest.** An item is done only when a test or picture from this round proves it. Read the numbers: passed, failed and skipped. Never weaken, skip or delete a test to make it pass.
7. **Save tokens.** Search before you open a large file, and read only the part you need. Do not repeat a test when nothing it covers has changed.
8. Never show or commit passwords, keys or client data. Do not send them to ChatGPT or another service.
9. Stop only programs you started. Other projects on this computer run tests and video renders; leave those alone. Do not delete data you did not make.

Work only in `D:/CodeCoNV-oplevering`, branch `ui/usability-2026-12-23`. `D:/CodeCoNV` is an old copy: change nothing there.

## One round

1. Take the first `OPEN` item from the progress file, in the order below.
2. Reproduce the fault in the running app, or with a test that fails.
3. Fix the cause with the smallest complete change. Check every caller.
4. Add or extend one test that fails without the fix.
5. Run the short checks. Open the pictures and look at them.
6. Commit. Write in the progress file: the item, the result, the proof, and any new fault you found.
7. If an item fails three times, write down what you tried, mark it `BLOCKED` and go on.

## Order of work

**1. Make the current version solid**

1. Build the current code and run the four fix tests: `draft-after-save`, `photo-queue-failure`, `v5-location-area` and `form-layout`. A layout difference means the change is wrong: put the approved layout back. In particular, check whether "Choose from gallery" and "Start over" were added to a form.
2. When they pass, commit all existing work as one starting point. About 200 files are uncommitted now.

**2. Finish the click-through**

3. Run `click-audit` for what is left: Reports, contractor, client, Client Portal, Contractor Portal, Management, Rapid Verify, Project Documents, the frame around the pages, HSE, HSE incident, Inspections, Technical instructions and Lessons Learned. Use a larger `CLICK_BUDGET` until "not reached" is 0. If one screen holds the same button many times, pressing it on a few records is enough; write down which ones.
4. Check each finding by hand before you call it a fault. The earlier run reported buttons that were only folded away.
5. Fix every real fault.

**3. Prove the fixes**

6. Audit no. 1, PIN account takeover. The fix is in `202612230002` and its database test passes. Put it in a migration of its own, update `expectedSchemaVersion`, and reset the local database. Prove in the browser that an email account is refused at PIN sign-in and that normal PIN sign-in still works.
7. The other items in the audit, one at a time. The code is written for nearly all of them; what is missing is proof in the running app.
8. Each account from sign-in to sign-out: organisation admin, project manager, supervisor, contractor and client by email, contractor and client by PIN. Check password recovery for the email accounts.
9. Each form: create, required fields, save a draft and come back, photo, drawing pin, sign, submit, edit, find it in the log, and open it in the report and the portal.
10. Offline: record, reload, reconnect, and check that exactly one record arrives. This needs the production build.

**4. Finish the look**

11. Follow `docs/product/design-direction.md` and the improvement plan. The direction is a well-made site document. Look at every screen at phone, tablet and laptop size, then the portals, sign-in, error pages and public website. No photo on the sign-in screen.
12. Remove an old style rule when you replace it, so that no new layer is stacked on top.
13. Extra graphics only where they help someone recognise something. Make them with ChatGPT in the owner's Chrome, in the style of the pictures in `apps/web/public/illustrations/`. If Chrome is not connected, go on without them.

**4b. Added by the owner on 23 December, after release 1**

The owner wants the whole app to work, to be easy to understand, uniform and professional, with nothing in it that looks generated. In this order, with a release for each block:

- **Dashboard.** Make the Overview visual: charts made only from the project's own records, next to the figures they explain. Charts may be added there. The menus, the module names and the forms keep their approved layout.
- **One look.** The same button, status stamp, table, empty state, dialog and message on every screen, in both languages. Things that differ must look different at a glance, also without colour.
- **Words.** Every label says what happens. No jargon, no mixed languages.
- **Public website.** Improve the site itself: content, structure, type, images, phone. Use only facts, names, projects and photos that are already on the site or in the repository. Never invent a client, a figure, a review or a project.
- **Icons and pictures** may come from ChatGPT, in the owner's Chrome. Never send client data, names or screenshots of records.

**5. Automate**

14. Build A1, A2, A4 and A5 from the improvement plan. A7, A8 and A9 wait for the owner.

**6. Release check**

15. Run once, in the background: `npm run lint`, `npm run test:design`, `npm test`, all database tests on an empty local database, and the complete Playwright suite on a production build.
16. Write `docs/operations/january-release-report.md`: what works, the proof, what is open, and what the owner must do.

## Tests, kept short

- **Every item:** `npx tsc --noEmit`, `npx eslint` on the changed files, and only the tests that touch the change.
- **After a style change, also:** `npm run lint:styles`, `npm run test:design`, `form-layout` and `ui-stability-audit`.
- **Once a day, or after a large change:** the quick set: `click-audit form-layout ui-stability-audit draft-after-save photo-queue-failure`. This is `npm run test:e2e:quick`; locally, start the same names through `tmp/polish-flows.sh`, which fills in the test accounts.
- **Once, at the end:** the complete suite. It takes hours.

How to run them:

| Step | Command, from `D:/CodeCoNV-oplevering` in Git Bash |
|---|---|
| Wait until the computer has room | `powershell -ExecutionPolicy Bypass -File tmp/when-quiet.ps1 -Minutes 40` |
| Build and start on port 3290 | `powershell -ExecutionPolicy Bypass -File tmp/polish-start.ps1` (in the background; stop the old one first) |
| Run tests | `bash tmp/polish-flows.sh <folder> <test names> --project=desktop-office --workers=2` |
| Click one screen | `ONLY="Reports" CLICK_BUDGET=90000 bash tmp/polish-flows.sh click click-audit --project=desktop-office --workers=2` |
| Summary of the clicks | `python tmp/click-summary.py` |
| Pictures of all screens | `VIEWPORTS=phone bash tmp/polish-audit.sh --output test-results/phone` |

## Known traps

- Below 1.5 GB of free memory or above 65% load, tests fail for no real reason. Wait, or use one worker. Do other work in the meantime.
- `ONLY` picks screens by name, and old results stay in `test-results/click-audit`. Check the time of a result before you count it.
- A run can skip every test and still say it succeeded.
- More than 20 sign-ins in 5 minutes are blocked locally.
- `day-report-lifecycle` works once a day per database. Reset the local database before running it again.
- The tests expect the first supervisor to be called "Supervisor Alpha". If signature tests fail on the name, reset and seed again: `SEED=1` before `tmp/polish-flows.sh`.
- "JWT issued at future" means the database clock runs ahead. Wait a minute.
- If Docker stops, use `tmp/docker-recover.ps1`.
- The document converter and mail do not run locally. A message that they are unavailable is expected.
- Many files use Windows line endings. Keep them.
- After a code change, build again before testing. The running version does not pick up changes.

## When to stop

Stop when every item is `DONE`, `BLOCKED` or `WAITING FOR OWNER`, the release check has run and the release report is written. Do not call the app ready while a test fails or a data or account fault is open. End with a short list of what the owner must decide and do.
