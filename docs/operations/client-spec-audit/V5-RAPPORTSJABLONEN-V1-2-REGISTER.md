# Rapportsjablonen v1.2 — rapportregister en acceptatiematrix

Branch `v5/rapportsjablonen-v1-2` (worktree `D:/CodeCoNV-rapportsjablonen`), gebaseerd op `v5/delivery` 20756f0.
Status: **niet gereed voor klantreview** — zie §5 (open punten). Alles hieronder is lokaal, met synthetische data.

## 1. Bronnen

| Bron | Locatie | Controle |
|---|---|---|
| CODECO_Rapportsjablonen_v1_2.pdf (23 p.) | `C:/Users/lrano/.claude/uploads/4df78031-…/ab1110ea-CODECO_Rapportsjablonen_v1_2.pdf` (zelfde bestand ook in `…/codex-remote-attachments/…/1-…pdf`) | SHA-256 2E307DB1…23F7E ✔ |
| CODECO_Rapportsjablonen_v1_2.docx | `…/0081c840-CODECO_Rapportsjablonen_v1_2.docx` | SHA-256 3FD19786…119763 ✔ |
| Excel v5.0 velden | als `apps/web/lib/forms/spec-forms.ts` + `spec-catalogue.ts` (gegenereerd uit de workbook) | veldsleutels en keuzelijsten gebruikt; per-tabelrij celcontrole: zie open punt O-14 |

De 71 zincodes zijn **machinaal** uit de Word-bron gehaald (`lib/reports/v12/sentence-library.en.json`, 143 varianten) en als seed in `report_sentence_defaults` gezet; test A12 vergelijkt de variant-aantallen per code met de brontabellen.

## 2. Wat er gebouwd is (route → code)

| Onderdeel | Code |
|---|---|
| Canoniek rapportmodel, secties per type (§7.1–7.8), nummering, lege-sectiezin | `lib/reports/v12/model.mjs`, `report-types.mjs` |
| Normalisatie: drafts eruit (ook CO met Approval status Draft), ander project eruit, Excel-statussen | `normalize.mjs` |
| §5 rekenregels incl. vorige periode, veroudering, LTI, EBS/SWM, douane, SRD/USD apart | `kpis.mjs`, `facts.mjs` |
| §6 zinnenmotor: voorwaarden, situatiegroepen, hash-variantkeuze, rotatie t.o.v. vorige uitgave, 0/1/meer | `sentences.mjs` |
| Word: Heading 1/2/Normal, tabellen, TOC (week/maand, gevuld uit de PDF-bladwijzers), liggende secties, content controls ExecutiveSummary/Narrative, kop/voet, foto's, handtekeningen | `docx.mjs`, `assets.mjs` |
| PDF: server-side LibreOffice via Gotenberg (lokaal container `codeco-rapport-gotenberg` :3410), PDF/A-2b, bladwijzers, fonts ingesloten | `convert.mjs` |
| Eén geautoriseerde selectie voor alle uitvoer | `server.mjs`, `app/api/reports/v12/route.ts` (summary · preview · pdf · docx · xlsx · zip · issue) |
| Datapakket §12.2 + JSON-schema `codeco.report-data.v1` | `data-package.mjs`, `schema-check.mjs` |
| Uitgifte/publicatie, bevroren Word+PDF, exportlog, idempotente jobs, instellingen, zinnenbibliotheek met versies | `supabase/migrations/202611280001_report_templates_v12.sql` |
| Planning: PDF + Word per bevoegde ontvanger, week = vorige ISO-week | `202611280002_scheduled_report_v12.sql`, `lib/reports/v12/scheduled.mjs`, `app/api/cron/reports/route.ts` |
| UI: Reports › Create report (paneel), Project Admin-instellingen + zinnen, record Export/Export data | `app/report-templates-panel.tsx`, `app/report-settings-admin.tsx`, `app/record-report-export.tsx` |

## 3. Werkbesluiten (omkeerbaar)

| WB | Besluit | Bron |
|---|---|---|
| WB-01 | Word-sjabloon = vaste sjabloondefinitie in code (`docx` lib) per type, niet een .docx-bestand met velden; de PDF wordt altijd uit die gegenereerde .docx geconverteerd. | §3 Bron, §10 ("vergelijkbaar") |
| WB-02 | Conversie: Gotenberg 8 (LibreOffice) op eigen server, `REPORT_CONVERTER_URL`, optioneel bearer-token. | §10 |
| WB-03 | Voorblad/kopblok is geen genummerde kop; geprinte koppen 1…n over ingeschakelde secties in bronvolgorde; "see section {{section_ref}}" wijst naar dat nummer. | §7, prompt §2 |
| WB-04 | Maand rij 5–12 = week 3,4,6,7,8,9,10 elk een maandsectie; week 11+12 gebundeld ("Change orders & agreements"); week 5 = maand rij 4. Per ISO-week gegroepeerd + maandtotaal. | §7.3 |
| WB-05 | Vertraging: uren ÷ 8 = werkdagen; Working/Calendar Days als dagen. | §5 |
| WB-06 | Gemiddelde workforce over dagen mét Workforce-record; feestdagen (lijst per project) niet in de noemer. | §5, §9 |
| WB-07 | Pass rate over gehouden inspecties: Accepted (=Pass), Accepted with Comments (=Pass with comments), Rejected/Re-inspection Required (=Fail); Not Ready/Cancelled tellen niet. | §5 + Excel v5.0 keuzelijst |
| WB-08 | Goedgekeurd CO-bedrag/dagen = cost/time impact bij Approval status Approved/Implemented/Closed (Excel kent geen apart goedgekeurd bedrag). | §5, §7.4 |
| WB-09 | Open aan periode-einde via sluitdatum (historie); overdue op de peildatum (= min(periode-einde, vandaag)). | §5 |
| WB-10 | Overlap S ↔ D/W/M: dag D01–D14 vervangen S01–S05, S08, S12–S15, S19; week W-codes vervangen S04/S07/S08/S12/S14/S18; maand M02 i.p.v. W05–W07, M05 i.p.v. W08/S09/S10, M07 i.p.v. W13. Tussencategorie zonder situatiezin valt terug op de neutrale S-zin (S04/S07/S08/S12). | §6.2 slotzin, prompt §5 |
| WB-11 | C05 A (geen kosten) / B (geen tijd) hebben verschillende betekenis: de variant met de juiste betekenis wordt gebruikt. | §6.5 |
| WB-12 | Dagen sinds LTI zonder ooit een LTI: dagen sinds projectstart (indien bekend), anders "–". | §5 |
| WB-13 | Bevroren uitgiftebestanden in `report_file_contents` (provider `database`), leesbaar volgens files-RLS. Productie kan later naar Blob. | §10 Opslag |
| WB-14 | Geplande week = vorige voltooide ISO-week (V5-09 gaf maandag t/m vervaldag). | §7.2 |
| WB-15 | Regen per dag = som Rainfall van alle Works Ongoing van die dag (letterlijk §5); bij meerdere records per dag kan dit dubbel tellen → CODECO-bevestiging gevraagd (O-17). | §5 |
| B1–B7 | Defaults: EN; PM Issued by uit; anonimiseren bij klantpublicatie aan; startset; bedrijfsgegevens via instellingen; drempels 90/75/±10/75/30 instelbaar; geen auteursvermelding eigen tekst. | §13 |

## 4. Acceptatiematrix A1–A17 (oplevercommit: zie §7)

| | Criterium | Bewijs | Resultaat |
|---|---|---|---|
| A1 | Elk §7-type Word én PDF; openen zonder fout | `v12-evidence/samples/` (25 types × 2), `office-check.json` (Word 16.0 = Office 2024 én Acrobat DC via COM: 50/50 geopend), LibreOffice-conversie van elke .docx | **Deels** — Word 2016 zelf niet getest; LibreOffice desktop niet apart geopend (engine wel) |
| A2 | Zelfde secties, getallen, foto's, handtekeningen | `samples/check-results.json` (koppen = bladwijzers, alle getallen uit Word in PDF, foto's, Pending-vakken) | **Pass** — let op: paginering Quality-rapport Word 3 p. / PDF 4 p. (R3 "zo goed als Word toelaat") |
| A3 | Geen AI/tekst-API (server-netwerklog) | `scripts/net-audit.cjs`, `v12-evidence/browser/network-audit.json` (sessie + rapportvenster: alleen 127.0.0.1:56621 en :3410) | **Pass** |
| A4 | Totalen = handtelling (3 dagen, 2 aannemers, 4 disciplines, SRD+USD) | `tests/report-v12.test.mjs` (A4 ×4), `tests/report-v12-integration.test.mjs` (DB-pad) | **Pass** |
| A5 | Drafts, andere projecten, buiten rechten | unit (drafts/ander project in totalen, tabellen, export), integratie (ander project geweigerd, beperkte incidentdetails weg, ZIP) | **Deels** — publicatie gezien door een klantportaalgebruiker niet getest |
| A6 | Voorwaarden, enkel/meervoud, lege-sectiezin | unit A6 ×3 | **Pass** |
| A7 | Handtekeningen §8, Pending, PM-only CO, geen reviewer/opdrachtgever, revisies | unit A7 ×3 | **Pass** |
| A8 | Kop/voet, logo, X van Y, aanmaaktijd, peildatum elke pagina | `check-results.json` A8_every_page (alle pagina's, 25 types) | **Pass** |
| A9 | Dag 24 foto's ≤ 30 s, < 10 MB; week/maand/ZIP | `v12-evidence/performance/performance.json`: dag 25,8 s, PDF 5,38 MB / Word 5,17 MB; week 4,7 MB; maand 3,3 MB; ZIP 6,5 MB | **Pass** — tijd incl. aanmaak van 24 synthetische 4032×3024-foto's; foto's niet uit Blob gelezen |
| A10 | v1 bytegelijk na bronwijziging; v2 eigen hashes | integratie A10 (+ trigger weigert wijzigen uitgifte en inhoud) | **Pass** |
| A11 | Admin wijzigt logo en zin; volgende rapport gebruikt het; uitgaven ongewijzigd | integratie A11 (RPC als Project Admin; supervisor geweigerd) | **Pass** — Admin-UI aanwezig, niet in browser doorgeklikt |
| A12 | Variantaantallen, twee weken verschillend, hergeneratie identiek | unit A12 ×3 | **Pass** |
| A13 | Drempels en groepen | unit A13 ×4 (incl. 90/89,9/75/74,9, ±10, 75 % van 7-daags, LTI 30) | **Pass** |
| A14 | Letterlijke Remarks en opmerking supervisor met record-ID | unit A14 | **Pass** |
| A15 | ZIP + schema + zelfde cijfers + zonder foto's + anonimiseren + log | integratie A15, browser-e2e (ZIP-inhoud) | **Pass** |
| A16 | Eigen tekst vervangt in Word én PDF; leeg = standaard; content controls | `v12-evidence/own-text/own-text-check.json` (12/12), Word COM ziet ExecutiveSummary + Narrative | **Pass** |
| A17 | Netwerkcontrole bij data-export, eigen tekst, preview, publicatie, planning | browser-e2e (export, eigen tekst, preview, uitgifte), `tests/report-v12-schedule.test.mjs` (cron) | **Deels** — publicatie náár het klantportaal niet in de geauditeerde run |

## 5. Open punten (houden de status open)

| # | Wat | Waarom open | Voorgestelde actie |
|---|---|---|---|
| O-1 | Nederlandse zinnenset (B1 optioneel) | niet gebouwd; NL getalnotatie wel | NL-varianten in `report_sentence_defaults` (language nl) + koppen |
| O-2 | Tekeninguitsnede met pin in CO/NCR/INC/Inspectie | alleen tekstverwijzing; geen afbeelding | uitsnede uit `drawing_pins` + tekeningbestand renderen |
| O-3 | Document Register / Outstanding Submittals | type bestaat, maar geen databron gekoppeld (lege sectie) | `project_documents` + revisies in de snapshot |
| O-4 | Export-knoppen op HSE Incident- en Inspectie-detail | wel op Issue/NCR en registerrecords; INC/Inspectie alleen via Reports-recordkiezer | knop toevoegen in die detailweergaven |
| O-5 | In Word aangepast bestand als bijlage bij uitgifte | kolom `edited_word_file_id` bestaat, geen RPC/UI | RPC + upload |
| O-6 | Paginering Word vs PDF (Quality: 3 vs 4) | lettertype-/regelafbreking LibreOffice vs Word | accepteren (R3) of tabelbreedtes aanpassen |
| O-7 | Word 2016 / LibreOffice desktop | niet beschikbaar op deze machine | handmatige check op een Word 2016-pc |
| O-8 | Gadugi op een Linux-server | licentie Microsoft-font; lokaal getest met Windows-fonts gemount | licentiebesluit CODECO; anders Segoe UI/Arial-terugval via `REPORT_FONT_FAMILY` |
| O-9 | Volledige CI-Playwright-suite | alleen de nieuwe spec gedraaid | volledige suite op dezelfde commit draaien |
| O-10 | Foto's uit Vercel Blob in rapporten | lezer gebouwd, niet getest met (fake-)Blob | run met `tests/e2e/fake-blob` |
| O-11 | Achtergrondtaak met zichtbare status voor zware rapporten | idempotente job-tabel voor uitgifte/ZIP; verzoek zelf synchroon | async wachtrij + melding "klaar" |
| O-12 | Publicatie door klantportaalgebruiker bekeken (A5/A17) | uitgifte getest, portaalweergave niet | client-account in seed + portal-e2e |
| O-13 | Admin-UI in browser doorklikken (A11) | RPC-pad getest | e2e op `ReportSettingsAdmin` |
| O-14 | Veldnummers per rapporttabelrij tegen Excel v5.0-cellen | velden via spec-sleutels; niet per rij tegen de werkbookcel gecontroleerd | rij-voor-rij-trace |
| O-15 | Maand-KPI-dashboard toont W1–W6 als de maand 6 ISO-weken raakt | bron noemt W1–W5 | besluit CODECO |
| O-16 | Aannemerhandtekening volgt sign-off-acties, niet rechtstreeks het Sign-off Workflow-blad | profieltabel niet uitgelezen | koppelen aan `workflow_profile` |
| O-17 | Regen = som per dag (WB-15) | mogelijk dubbeltelling | CODECO-bevestiging |

## 6. Reproduceren

```
# conversieservice (Windows-fonts alleen lokaal gemount)
docker run -d --name codeco-rapport-gotenberg -p 127.0.0.1:3410:3000 -v <fonts>:/usr/local/share/fonts/codeco:ro gotenberg/gotenberg:8
# eigen stack (project_id CodeCoNV-rapportsjablonen, poorten 566xx), CI-CLI
npx supabase@2.109.1 start -x studio,imgproxy,edge-runtime,functions,analytics,vector,realtime --workdir <stack>
node tests/fixtures/report-v12/seed-db.mjs                       # accounts + testset
node --test tests/report-v12.test.mjs                              # A4–A7, A12–A14
REPORT_SEED=<seed.json> node --test tests/report-v12-integration.test.mjs     # A4/A5/A10/A11/A15
REPORT_SEED=<seed.json> REPORT_APP_URL=http://localhost:3511 node --test tests/report-v12-schedule.test.mjs
npx playwright test tests/e2e/report-templates-v12.spec.ts --project=desktop-office   # UI + A3/A17
node scripts/report-v12-samples.mjs <dir>; python scripts/report-v12-check.py <dir>; powershell -File scripts/report-v12-office-check.ps1 <dir>
node scripts/report-v12-performance.mjs <dir>; node scripts/report-v12-owntext.mjs <dir>
```

## 7. Gates op de oplevercommit

Lint ✔ · test:design 9/9 ✔ · `npm test` (build + 417 tests) ✔ · `npm audit --omit=dev` 0 ✔ · `supabase@2.109.1 db lint` ✔ ·
`supabase@2.109.1 test db` 1092/1092 ✔ (schone installatie incl. 202611280001/0002) · integratie 6/6 ✔ · planning 1/1 ✔ · browser-e2e 1/1 ✔.
Upgrade: beide migraties ook toegepast op een bestaande gevulde database. Niet gedraaid: volledige CI-Playwright-suite (O-9).
Lokaal gevonden en opgelost via de gates: nieuwe tabellen kregen via standaardprivileges schrijfrechten voor `anon/authenticated` → expliciet ingetrokken.
