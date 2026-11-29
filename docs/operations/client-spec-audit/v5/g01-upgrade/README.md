# G01 upgrade proof (28-11-2026)

An existing database at `main`'s schema is upgraded to the combined delivery, the way production would be.

1. `db reset --version 202611250001` (the newest migration on `main`).
2. Records made by `main`'s own seed scripts (`git show main:apps/web/tests/e2e/seed-*.mjs`), plus
   [`upgrade-extra.sql`](upgrade-extra.sql): a workforce row and a photo without the v5 Record IDs.
3. `supabase migration up --local`: the 32 newer migrations up to `202611290001`
   ([log](upgrade-migration-up.log)).

| Check | Result |
|---|---|
| Row counts before and after ([before](upgrade-before.json), [after](upgrade-after.json)) | Equal: 4 findings, 3 actions, 1 HSE, 3 register entries, 1 day report, 1 attendance row, 1 file, 1 photo, 5 users |
| Findings and actions (id, number, title, status) | Byte-identical before and after (`cmp`) |
| v5 Record IDs on the older records | Backfilled: `E2E-001-WF-2026-0001` (workforce), `E2E-001-PH-2026-0001` (photo); no record left without a number |
| Browser on the upgraded database ([result](upgrade-browser.txt)) | 5 passed, 2 skipped: G09 record links, G08 Single record, scheduled report, notification destinations. The two skipped roles hold no notifications in `main`'s seed |

Run again: `S=<scratch folder> bash upgrade.sh` on the integratie stack (it refuses any other API port).
