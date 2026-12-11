# Rapportsjablonen v1.2 — rapportregister en acceptatiematrix

Branch `v5/rapportsjablonen-v1-2` (worktree `D:/CodeCoNV-rapportsjablonen`), gebaseerd op `v5/delivery` 20756f0.
Status: zie §7 (gates op de oplevercommit). Alles is lokaal getest, met synthetische data, een eigen Supabase-stack
(`CodeCoNV-rapportsjablonen`, CLI 2.109.1 zoals CI) en een lokale converter.

## 1. Bronnen

| Bron | Locatie | Controle |
|---|---|---|
| CODECO_Rapportsjablonen_v1_2.pdf (23 p.) | `C:/Users/lrano/.claude/uploads/4df78031-…/ab1110ea-CODECO_Rapportsjablonen_v1_2.pdf` (zelfde bestand als `…/codex-remote-attachments/…/1-…pdf`) | SHA-256 2E307DB1…23F7E ✔ |
| CODECO_Rapportsjablonen_v1_2.docx | `…/0081c840-CODECO_Rapportsjablonen_v1_2.docx` | SHA-256 3FD19786…119763 ✔ |
| Excel v5.0 velden | `apps/web/lib/forms/spec-forms.ts`, `spec-catalogue.ts`, rijen in `OPUS-TRACE-EXCEL.md` | rij-voor-rij-trace: [V5-RAPPORTSJABLONEN-V1-2-EXCEL-TRACE.md](V5-RAPPORTSJABLONEN-V1-2-EXCEL-TRACE.md) |
| Sign-off Workflow (Excel v5.0) | `apps/web/lib/forms/signoff.ts` (= de stage-tabel in de database, test F16) | bepaalt aannemervakken (§8, R4) |

De 71 zincodes zijn machinaal uit de Word-bron gehaald (`sentence-library.en.json`, 143 varianten) en geseed in
`report_sentence_defaults`; de optionele Nederlandse set staat in `sentence-library.nl.json` (71 codes).

## 2. Wat er gebouwd is (route → code)

| Onderdeel | Code |
|---|---|
| Canoniek rapportmodel, secties per type (§7.1–7.8), nummering, lege-sectiezin (EN/NL) | `lib/reports/v12/model.mjs`, `report-types.mjs` |
| Normalisatie: drafts eruit (ook CO met Approval status Draft), ander project eruit, Excel-statussen | `normalize.mjs` |
| §5 rekenregels incl. vorige periode, veroudering, LTI, EBS/SWM, douane, SRD/USD apart, PM-goedgekeurd bedrag | `kpis.mjs`, `facts.mjs` |
| §6 zinnenmotor: voorwaarden, groepen, hash-variantkeuze, rotatie, 0/1/meer, lidwoorden; NL-set | `sentences.mjs`, `sentence-library.{en,nl}.json` |
| Word: Heading 1/2/Normal, tabellen, TOC (gevuld uit de PDF-bladwijzers), liggende secties, content controls, kop/voet, foto's, handtekeningen, tekeninguitsnede met pin, exacte regelhoogtes | `docx.mjs`, `assets.mjs` |
| PDF: LibreOffice via Gotenberg, PDF/A-2b, bladwijzers, fonts ingesloten; image met fontketen Gadugi → Segoe UI → Arial/Liberation Sans | `convert.mjs`, `deploy/report-converter/` |
| Eén geautoriseerde selectie voor alle uitvoer; achtergrondtaken met status en herhaling | `server.mjs`, `files.mjs`, `app/api/reports/v12/route.ts` |
| Datapakket §12.2 + schema `codeco.report-data.v1` | `data-package.mjs`, `schema-check.mjs` |
| Uitgifte/publicatie, bevroren Word+PDF, aangepast-Word-bijlage, exportlog, jobs, instellingen, zinnenbibliotheek | migraties `202611280001`, `…0002`, `…0003` |
| Planning: PDF + Word per bevoegde ontvanger, week = vorige ISO-week | `…0002`, `scheduled.mjs`, `app/api/cron/reports/route.ts` |
| UI: Reports › Create report (paneel met taal, achtergrondtaken, uitgegeven versies), Project Admin-instellingen en zinnen, Export/Export data op Issue/NCR/register-, inspectie- en HSE-rijen | `app/report-templates-panel.tsx`, `report-settings-admin.tsx`, `record-report-export.tsx`, `forms/record-list.tsx` |

## 3. Werkbesluiten (omkeerbaar)

| WB | Besluit | Bron |
|---|---|---|
| WB-01 | Word-sjabloon = vaste sjabloondefinitie in code per type; de PDF wordt altijd uit die gegenereerde .docx geconverteerd. | §3 Bron, §10 |
| WB-02 | Conversie: eigen converter-image (Gotenberg 8 / LibreOffice), `REPORT_CONVERTER_URL`, optioneel bearer-token; alleen lokaal of privé netwerk. | §10 |
| WB-03 | Voorblad/kopblok is geen genummerde kop; koppen 1…n over ingeschakelde secties in bronvolgorde; sectieverwijzingen wijzen naar dat nummer. | §7 |
| WB-04 | Maand rij 5–12 = week 3,4,6,7,8,9,10 elk een maandsectie, week 11+12 gebundeld; per week gegroepeerd + maandtotaal. | §7.3 |
| WB-05 | Vertraging: uren ÷ 8 = werkdagen; Working/Calendar Days als dagen. | §5 |
| WB-06 | Gemiddelde workforce over dagen mét Workforce-record; feestdagen (per project) niet in de noemer. | §5, §9 |
| WB-07 | Pass rate: Accepted = Pass, Accepted with Comments = Pass with comments, Rejected/Re-inspection Required = Fail; Not Ready/Cancelled tellen niet. | §5 + Excel |
| WB-08 | Goedgekeurd CO-bedrag/dagen = `approved_amount` / `approved_days` uit de PM-goedkeuringsdialoog (Excel CO rij 20); zonder die waarden de dialoogstandaard (aangevraagde impact). | §5, §7.4, Excel |
| WB-09 | Open aan periode-einde via sluitdatum; overdue op de peildatum. | §5 |
| WB-10 | Overlap S ↔ D/W/M zoals in `summaryPlans`; tussencategorie zonder situatiezin valt terug op de neutrale S-zin. | §6.2 |
| WB-11 | C05 A (geen kosten) / B (geen tijd): de variant met de juiste betekenis. | §6.5 |
| WB-12 | Dagen sinds LTI zonder LTI: dagen sinds projectstart. | §5 |
| WB-13 | Bevroren uitgiftebestanden en resultaten van achtergrondtaken in `report_file_contents` (provider `database`), leesbaar volgens files-RLS. | §10 Opslag |
| WB-14 | Geplande week = vorige voltooide ISO-week. | §7.2 |
| WB-15 | Regen/uren verlet per dag = hoogste waarde per dienst, opgeteld over diensten (meerdere records van één dag melden hetzelfde weer); instelling "som" = letterlijke §5. | §5 |
| WB-16 | Maand-KPI-kolommen W1–W5 = dagblokken 1–7, 8–14, 15–21, 22–28, 29–einde. | §7.3 |
| WB-17 | Aannemer in rapport alleen bij een contractor/partij-stap van het Sign-off Workflow-profiel van dat formulier. | §8, R4 |
| WB-18 | NL-rapport: zinnen, koppen, lege-sectiezinnen, kop/voet en getalnotatie in het Nederlands; veldnamen blijven de Excel v5.0-namen (Engels), veldwaarden zoals ingevoerd. NL-zinnen getalneutraal geformuleerd. | B1, §6.1 |
| WB-19 | Rapporttypenamen (Weekly Progress Report e.a.) blijven de bronnamen, ook in NL. | §7 |
| WB-20 | Uitgiftebestanden krijgen geen `document_code` (uniek per project, hoort bij het record zelf). | databank |
| WB-21 | Anonimiseren nummert een persoon één keer per rapport (rol + nummer), gelijk in Word, PDF, JSON, Excel en foto-index; bedrijfsnamen blijven (G04, D-68). | §12.2, A15 |
| WB-22 | Geplande levering = Word én PDF van het opgeslagen sjabloon; zonder converter wacht de levering met reden en kan opnieuw verstuurd worden, nooit een Excel-vervanging (G05, D-62). | §3, Word §11.1 |
| WB-23 | Offline aanvraag = achtergrondjob met vaste idempotentiesleutel, per account en project, blijft staan tot het bestand is overgedragen (G06, D-63). | §3, §10 |
| WB-24 | Eén formulierselectie voor scherm, Word, PDF, Excel, ZIP en planning; sectie zonder formulieren vervalt, nummering 1..n; lege lijst = geen (G07, D-64). | §2, §12.2 |
| WB-25 | Single record bevat ook Photos (PH) en Workforce (WF), in Reports en via Export op het record (G08). | §7.8 |
| WB-26 | Recordlink = `?project=&nav=project&tab=<formulier>&record=`; blijft bewaard tijdens inloggen; zonder projecttoegang een melding (G09, D-65). | §4.3 |
| WB-27 | Projectdag = Paramaribo-dag voor uitgiftedatum, peildatum en overdue (G10, D-69). | §4.3, §9 |
| WB-28 | Historievenster van een rapport hoogstens 366 dagen vóór het periode-einde (databanklimiet 367 dagen; D-66). | databank |
| WB-29 | Preview tekent de PDF-pagina's met de eigen pdf.js-viewer in plaats van een iframe (leeg op Android, CSP; D-67). | §3 |
| B1–B7 | EN met NL optioneel; PM Issued by uit; anonimiseren bij klantpublicatie aan; startset; bedrijfsgegevens via instellingen; drempels 90/75/±10/75/30 instelbaar; geen auteursvermelding eigen tekst. | §13 |
| Font | Gadugi alleen waar de licentie het toelaat (CODECO-besluit); anders Segoe UI → Arial/Liberation Sans, aangetoond in `v12-evidence/fonts/`. | §3 |

## 4. Acceptatiematrix A1–A17

| | Criterium | Bewijs | Resultaat |
|---|---|---|---|
| A1 | Elk §7-type Word én PDF; openen zonder fout in Word 2016+, LibreOffice, Adobe Reader | `v12-evidence/samples/` (25 types × 2): `office-check.json` (Microsoft Word 16.0 / Office 2024, compatibiliteitsmodus 15 = Word 2013+-formaat, en Adobe Acrobat DC: 50/50), `libreoffice-check.json` (LibreOffice Writer 26.8 opent en bewaart 25/25) | **Pass** |
| A2 | Zelfde secties, getallen, foto's, handtekeningen | `samples/check-results.json`; `pagination-check.json` (paginatelling Word = PDF voor 25/25) | **Pass** |
| A3 | Geen AI/tekst-API | `scripts/net-audit.cjs`, `browser/network-audit.json` (sessie + rapportvenster: alleen 127.0.0.1:56621 en de converter). Bij het laden van de app vraagt de bestaande weerchip open-meteo aan; dat is geen tekstdienst en valt buiten het rapportvenster (`otherExternalNotText`) | **Pass** |
| A4 | Totalen = handtelling | `tests/report-v12.test.mjs`, `tests/report-v12-integration.test.mjs` | **Pass** |
| A5 | Drafts, andere projecten, buiten rechten — ook ZIP en publicatie | unit + integratie; `tests/report-v12-storage-portal.test.mjs` (klantportaalgebruiker leest alleen de gepubliceerde bestanden; lid van ander project krijgt niets) | **Pass** |
| A6 | Voorwaarden, enkel/meervoud, lege-sectiezin | unit (EN en NL) | **Pass** |
| A7 | Handtekeningen §8, Pending, PM-only CO, geen reviewer/opdrachtgever, revisies, aannemer volgens profiel | unit A7 + O-16 | **Pass** |
| A8 | Kop/voet, logo, X van Y, aanmaaktijd, peildatum elke pagina | `check-results.json` (alle pagina's, 25 types) | **Pass** |
| A9 | Dag 24 foto's ≤ 30 s en < 10 MB; week/maand/ZIP | `performance/performance.json`: dag 24 foto's 14,5 s (incl. aanmaken van de synthetische foto's), PDF 5,38 MB / Word 5,17 MB; week 4,70 MB; maand 3,25 MB; ZIP 6,52 MB | **Pass** |
| A10 | v1 bytegelijk na bronwijziging; v2 eigen hashes | integratie A10 (+ triggers weigeren wijzigen) | **Pass** |
| A11 | Admin wijzigt logo en zin zonder ontwikkelaar | integratie A11 + browser-e2e (beheerscherm) | **Pass** |
| A12 | Variantaantallen, rotatie, reproduceerbaarheid | unit A12 | **Pass** |
| A13 | Drempels en groepen | unit A13 | **Pass** |
| A14 | Letterlijke Remarks en opmerking supervisor met record-ID | unit A14 | **Pass** |
| A15 | ZIP + schema + zelfde cijfers + zonder foto's + anonimiseren + log | integratie A15, browser-e2e | **Pass** |
| A16 | Eigen tekst vervangt in Word én PDF; leeg = standaard; content controls | `own-text/own-text-check.json` (12/12), Word COM ziet beide controls, browser-e2e (plakken + controls) | **Pass** |
| A17 | Netwerkcontrole bij export, eigen tekst, preview, publicatie, planning | browser-e2e (incl. uitgifte), `tests/report-v12-schedule.test.mjs` (cron) | **Pass** |

## 5. Eerdere open punten O-1 … O-17

| # | Was | Opgelost met | Bewijs |
|---|---|---|---|
| O-1 | NL-zinnenset | 71 NL-codes, NL-koppen/lege zinnen/getalnotatie, taalkeuze in paneel en instellingen | unit O-1, `samples-nl/`, browser-e2e (NL maandrapport) |
| O-2 | Tekeninguitsnede met pin | `drawing_pins` + tekening (PDF via pdf.js/canvas of afbeelding), uitsnede met rode pin in Word en PDF | `tests/report-v12-storage-portal.test.mjs`, `samples/…NCR-2026-0001…` |
| O-3 | Documentregister zonder bron | `project_documents` + huidige revisie; openstaande indieningen | storage-portal-test O-3, `samples/…Document-Register…` |
| O-4 | Export op INC/Inspectie-detail | Export/Export data op inspectie- en HSE-rijen (incident → §7.6, observatie → generiek) | code + typecheck; knoppen gebruiken dezelfde route als de geteste |
| O-5 | Aangepast Word als bijlage | `attach_edited_word` (herkomst, hash, "niet officieel"), UI in uitgegeven versies | storage-portal-test, browser-e2e |
| O-6 | Paginering Word ≠ PDF | exacte regelhoogtes | `pagination-check.json` 25/25 gelijk |
| O-7 | Word 2016 / LibreOffice desktop | Word 16.0 (Office 2024) = "2016 of nieuwer", compat-modus 15; LibreOffice Writer zelf | `office-check.json`, `libreoffice-check.json` |
| O-8 | Gadugi op Linux | converter-image met fontketen; licentiekeuze blijft bij CODECO | `fonts/font-fallback.json` |
| O-9 | Volledige CI-Playwright-suite | gedraaid op eigen stack: 168 passed, 0 failed | §7 |
| O-10 | Foto's uit Blob | foto- en tekeningbestanden via de gedeelde lezer uit (lokale nep-)Blob; ontbrekende bestandsrijen onder RLS opgehaald | storage-portal-test O-10 |
| O-11 | Achtergrondtaak met status | `background: true` → job met status, resultaatbestanden, herhaalbaar; paneel volgt de status | browser-e2e (maandrapport) |
| O-12 | Publicatie bij klantportaalgebruiker | klant ziet publicatie en leest exact de bevroren PDF + Word; B3-anonimisering | storage-portal-test |
| O-13 | Admin-UI doorklikken | browser-e2e als Project Admin (weerregel + zin W01) | `report-templates-v12.spec.ts` |
| O-14 | Rij-trace Excel | gegenereerd trace-document; 13 velden met afwijkende addendumnummering, zelfde veldnaam | `V5-RAPPORTSJABLONEN-V1-2-EXCEL-TRACE.md` |
| O-15 | W1–W6 | WB-16 | unit O-15 |
| O-16 | Aannemer vs profiel | WB-17 | unit O-16 |
| O-17 | Regen dubbel geteld | WB-15 (instelbaar) | unit A4 |

Gevonden en opgelost tijdens deze ronde: uitgiftebestanden botsten op `files.document_code` (recordrapporten konden niet
worden uitgegeven); de gedeelde bestandslezer gaf database-bestanden leeg terug; foto's zonder bestandsrij in de snapshot;
`auth.getUser()` op een token-client in de route; "a EBS" → "an EBS"; het beheerscherm had geen opmaak (Save werd bedekt);
CO-goedkeuring gebruikte het aangevraagde i.p.v. het goedgekeurde bedrag; nieuwe tabellen kregen standaard schrijfrechten.

## 6. Reproduceren

```
docker build -t codeco-report-converter deploy/report-converter
docker run -d -p 127.0.0.1:3414:3000 -v <licensed fonts>:/usr/local/share/fonts/codeco:ro codeco-report-converter
npx supabase@2.109.1 start --workdir <stack>       # project_id CodeCoNV-rapportsjablonen, poorten 566xx
node tests/fixtures/report-v12/seed-db.mjs           # accounts + testset
node --test tests/report-v12.test.mjs
REPORT_SEED=<seed.json> node --test --test-concurrency=1 tests/report-v12-integration.test.mjs tests/report-v12-storage-portal.test.mjs
REPORT_SEED=<seed.json> REPORT_APP_URL=http://localhost:3511 node --test tests/report-v12-schedule.test.mjs
npx playwright test tests/e2e/report-templates-v12.spec.ts --project=desktop-office
node scripts/report-v12-samples.mjs <dir>; python scripts/report-v12-check.py <dir>
powershell -File scripts/report-v12-office-check.ps1 <dir>; bash scripts/report-v12-libreoffice-check.sh <dir>
node scripts/report-v12-performance.mjs <dir>; node scripts/report-v12-owntext.mjs <dir>
python scripts/report-v12-excel-trace.py OPUS-TRACE-EXCEL.md lib/reports/v12/model.mjs - <out.md>
```

## 7. Gates op de oplevercommit

Codecommit: `f1aef0b` (+ `53f0408`, alleen de poort in de planningstest). Bewijs en dit register in de commit daarna.
Stack: `supabase@2.109.1` (Postgres 17.6, zoals CI), converter `codeco-report-converter` op :3414.

| Gate | Resultaat |
|---|---|
| `npm test` (build + alle unit-tests) | 422/422 |
| lint | 0 fouten |
| `test:design` | 9/9 |
| `npm audit` | 0 kwetsbaarheden |
| `supabase db lint` | schoon |
| pgTAP (schone installatie) | 1092/1092 |
| CI-browserflows (Playwright, volledige suite) | 168 passed, 0 failed, 165 skipped (viewport-skips in de specs zelf) |
| UI-audit capture | 1 passed |
| Rapport-unit (`report-v12.test.mjs`) | 29/29 |
| Integratie + storage/portaal + planning (sequentieel, verse seed) | 10/10 |
| Browser-e2e rapportsjablonen | 3/3 |
| Voorbeelden: `check-results.json` / Word+Acrobat / LibreOffice / paginering | ALL PASS / 50/50 / 25/25 / 25/25 gelijk |
| Eigen tekst | 12/12 |
| A9 prestaties | binnen 30 s en 10 MB |

Open eisen: 0. Overgeslagen verplichte checks: 0. Status: **gereed voor klantreview**.

Kanttekeningen (geen open eis): Gadugi wordt alleen meegeleverd als CODECO de licentie regelt; zonder Gadugi valt de
converter terug op Segoe UI → Arial/Liberation Sans (aangetoond). Integratietests draaien sequentieel
(`--test-concurrency=1`) omdat ze dezelfde testdatabase delen.

## 8. Integratie met v5 en gecombineerde audit (28-11-2026)

Branch `v5/integratie`, eindcommit `90a6400`. G04–G10 uit de gecombineerde audit zijn opgelost (WB-21 … WB-29, besluiten D-62 … D-69 in het [besluitenregister](V5-DECISION-REGISTER.md)); per punt het bewijs in het [opleverregister](V5-OPLEVERREGISTER.md#gecombineerde-audit-g01g10-integratie-28-11-2026).

| Gate op `90a6400` | Resultaat |
|---|---|
| `npm test` (build + unit, incl. `report-v12`, `report-v12-audit-g`, `report-v12-scheduled-run`, `report-v12-offline-queue`) | 458/458 |
| pgTAP schone installatie | 1126/1126 |
| Integratie + storage/portaal (verse rapportseed, sequentieel) | 9/9 |
| Planning (converter uit → wachtend, opnieuw, outbox Word + PDF) | 1/1 |
| Browser `report-templates-v12` + `v5-report-offline` (desktop en tablet; PDF-preview tekent pagina's, recordlinks uit de PDF openen het record) | 7 passed, 0 failed |
| Browser G05/G08/G09 (`v5-scheduled-report`, `v5-report-single-record`, `v5-report-record-links`) | groen in de v5-batch |
| Voorbeelden op `f8e1f9c` (zelfde app-code): Word + Acrobat / LibreOffice / eigen tekst / prestaties | 50/50 / 25/25 / 12/12 / binnen grenzen ([bewijs](v12-evidence/integratie-f8e1f9c/)) |

`report-v12-check.py` toetst de voettekst in het Engels; voor de NL-voorbeelden is "Pagina X van Y" apart nagelopen (102/102 pagina's). `S4_gadugi` faalt zolang de converter geen gelicentieerde Gadugi heeft; dan geldt de terugval Segoe UI.
