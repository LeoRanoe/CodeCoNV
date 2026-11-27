# CODECO v5 opleverregister

Hervatbaar register voor de [opleveraudit](V5-OPLEVERAUDIT-2026-11-27.md) en de [formulierchecklist](V5-FORMULIER-CHECKLIST.md). Eén rij per bron-ID. Werk bij na elke batch.

## Startstaat

| Gegeven | Waarde |
|---|---|
| Branch | `audit/opus-inspection-start` (tracking `origin/audit/opus-inspection-start`) |
| Basiscommit | `16c28f32085431cb449e5bca9f39aece4a09d23e` |
| Werkboom bij start | Schoon op tracked bestanden; alleen ongetrackte `tmp/`, `.claude/launch.json` en de drie auditdocumenten |
| Bron-ZIP | `C:/Users/lrano/Desktop/CODECO_Developer_Package_v5.zip`, SHA-256 `227ffdfae7857655529f088923cf4807259a6db1c3a7d96b814f5effc9f3b457` — komt overeen. Uitgepakt in de sessie-scratchpad (`pkg/`), 19 bestanden: README, Excel v5.0, Word v2.0, mockups 00–15 |
| Lokale stack | Supabase CLI 2.109.1, container `supabase_db_CodeCoNV`; migraties via `migration up --local` (upgradepad op bestaande data) |

Statussen: `geverifieerd` · `geïmplementeerd — verificatie open` · `open` · `n.v.t. volgens bron` · `externe input vereist`.

## Auditpunten V5-01 … V5-11

| ID | Bron | Status | Bewijs | Commit | Oorzaak / keuze | Eerstvolgende stap |
|---|---|---|---|---|---|---|
| V5-01 Photos-flow | Excel `Photos!B5,B10`, `Sign-off Workflow!A14:H14`, mockup 01 | open | — | — | — | Photos-create vanuit Workspace traceren; EXIF-opnametijd en PHOTO-LOG-SUPERVISION-profiel |
| V5-02 WF-nummer | `START HERE` r29, `Workforce` r3 (F, I), r17/20 WF-ATTENDANCE-SUPERVISION, mockup 04 | geïmplementeerd — verificatie open (browser, export, gelijktijdig opslaan via UI) | DB: `supabase/tests/051_workforce_record_ids.pgtap.sql` 7/7 (lege dag geen nummer, volgorde, zelfde dag houdt nummer, jaarwissel, onwijzigbaar). Upgrade: `migration up` nummerde de bestaande lokale dag `E2E-001-WF-2026-0001`. Zoeken: `search_project_archive(..., 'WF-2026', ...)` vindt die dag. Unit: `tests/form-logs.test.mjs` "V5-02". | zie git log "V5-02" | Keuze: de logische Workforce-record = de telling van één rapportdatum van het project; die staat als attendance-rijen op de day report en WF-ATTENDANCE tekent op de day report, dus `day_reports.workforce_number`, uitgegeven bij de eerste werknemersrij (niet bij een lege dag). Jaar = jaar van de rapportdatum. Gelijktijdigheid: `for update` op de day report + advisory lock per prefix. Form Log houdt rijen per gebouw (gebouwfilter, D-39) met hetzelfde WF-nummer; auto bar toont het nummer zodra het bestaat, anders "On submit". Lokaal is de archive-functie na de eerste `migration up` handmatig opnieuw toegepast; een schone installatie draait het volledige bestand. | Browser: Workforce openen, tellen, indienen → auto bar en Form Log tonen WF-nummer; `workforce-on-site.spec.ts` actualiseren op de nieuwe tabel; schone `db reset` |
| V5-03 Locatieblok tekening/pin | `Form Steps & Location`, Word §3/§4.3 | open | — | — | — | Gedeeld locatieblok in spec-fields voor 05–07, 09–12, 14 |
| V5-04 WO/WC werkitems | `Works Ongoing!B16:I16`, `Activity Detail Guide` H/I | open | — | — | — | `work_item` → activiteitsafhankelijke multiselect + Remarks bij Other |
| V5-05 MAT PO-link | `Materials Delivery!B7:I17` | open | — | — | — | Koppelbare projectgebonden PO-bron naast vrije tekst |
| V5-06 Inspection classificatie server | `Inspections` r7–10 (type, categorie, discipline), r14 (checklistversie), r15–22 (resultaat, bevindingen); `Sign-off Workflow` r22 | geïmplementeerd — verificatie open (browser `inspection-workflow`, checklist inline in mockup 09) | DB: `supabase/tests/052_inspection_server_rules.pgtap.sql` 11/11 (start zonder classificatie/ongeldige type of categorie geweigerd en laat niets achter; classificatie + serverrevisie opgeslagen; retry met zelfde sleutel ongewijzigd; ongeldig resultaat niet opgeslagen; voltooien vereist resultaat en bevindingen). Unit: rules-test genereert nu ook `inspection`. | zie git log "V5-06" | Oorzaak: `spec_form_rules` bevatte geen `inspection` (generator sloeg formulieren zonder sheet layout over) en `spec_form_of` kende de tabel niet, dus geen enkele serverregel. Nu: regels + opslagvalidatie-trigger, nieuwe `start_project_inspection(..., p_spec)` die classificatie vereist, controleert en atomisch opslaat met de revisie uit de template, en een trigger bij `complete_project_inspection` (status → passed/failed) die de verplichte velden controleert. Inspecties zonder formulierwaarden (vóór v5) voltooien zoals voorheen. Client stuurt de classificatie mee met de start en valt terug op oudere signaturen met één idempotentiesleutel. | Browser: Inspection starten met/zonder classificatie, checklist, resultaat, voltooien, heropenen |
| V5-07 CO tijdseenheid en goedkeuringsstatus | `Change Order` r14 (E), r16 (F, I), r20, r31/34 CHANGE-APPROVAL-SUPERVISION; Word §3.1 | geïmplementeerd — verificatie open (browser) | Unit: `apps/web/tests/spec-server-rules.test.mjs` "V5-07" + 54 bestaande spec-tests groen. DB: `supabase/tests/049_change_order_v5.pgtap.sql` 9/9 op lokale DB na `migration up` (upgrade). | zie git log "V5-07" | (1) catalogus gebruikte PDR-eenheden incl. Hours → eigen `changeTimeUnits` uit CO r14. (2) `approval_status` was kiesbaar in het formulier → `derived`, server zet Pending PM Approval bij submit/resubmit en Returned bij return; Approved/Rejected bestond al. (3) Bestaande ingediende CO's krijgen Pending PM Approval via migratie. Oude waarde "Hours" blijft zichtbaar (tegel en dropdown). Zelfgoedkeuring was al geblokkeerd. | Browser: CO aanmaken, indienen, PM-dialoog retour/goedkeuring, status in auto bar en Form Log; plaats van de status in de auto bar tegen mockup 11 |
| V5-08 INC eigen schaal | `HSE Incident Registration` r21 (E, F, I), `Risk & Severity Scales` r21–26 | geïmplementeerd — verificatie open (browser, letseltoegang) | Unit: `tests/spec-v5-defaults.test.mjs` "V5-08" (schaal, alle zes letselklassen, schade Major/Total Loss, handmatige correctie blijft). DB: `supabase/tests/050_incident_severity_scale.pgtap.sql` 4/4 na `migration up` (upgrade). | zie git log "V5-08" | Veld gebruikte de HSE-observatieschaal (`risk_severities`). Nu eigen `incidentSeverities` uit het schaalblad, als klikknoppen (≤5 opties). Suggestie = hoogste niveau uit letsel/schade; de bron noemt geen niveau voor milieu-impact, dus daaruit geen suggestie (kleinste interpretatie). Oude waarden blijven zichtbaar; recordernst: Level 1→low, 2→medium, 3–4→high, 5→critical. NL-labels toegevoegd. | Browser: incident registreren met Lost Time → Level 3, corrigeren, indienen, heropenen; letselvelden alleen voor HSE-bevoegden; Form Log-filter en export |
| V5-09 Geplande rapporten | Word §11.1, §14, §17.5 | open | — | — | — | `run_due_report_schedules` → echte rapportsnapshot + lokale transportadapter |
| V5-10 Rapid Verify | Word §10.1, §19 | open | — | — | — | Delivery/Inspection-bron, vereistenlijst per materiaalgroep, Issue/Return |
| V5-11 Rapportfilters | Word §2, §11.1, §17.5 | open | — | — | — | 15 formulieren + Actions + Project Documents, preview, gebouw/niveau/contractor-filters |

## Formulierchecklist

De 333 rij-ID's staan in [V5-FORMULIER-CHECKLIST.md](V5-FORMULIER-CHECKLIST.md). Vinkjes worden pas gezet na bewijs op de betreffende commit. Stand: 0 rijen afgevinkt in deze run.

## Uitgevoerde checks

| Datum | Commit | Commando | Exit | Resultaat |
|---|---|---|---|---|
| 2026-11-27 | werkboom op `16c28f3` + V5-07 | `node --test tests/spec-forms.test.mjs tests/spec-server-rules.test.mjs tests/close-verify-approve.test.mjs tests/form-logs.test.mjs tests/auto-actions.test.mjs tests/spec-v5-defaults.test.mjs` | 0 | 54/54 |
| 2026-11-27 | idem | `supabase migration up --local` | 0 | `202611270001` toegepast op bestaande lokale data |
| 2026-11-27 | idem | pgTAP `049_change_order_v5.pgtap.sql` (los, in transactie) | 0 | 9/9 |
| 2026-11-27 | `f529f98` + V5-08 | `node --test tests/spec-v5-defaults.test.mjs tests/spec-server-rules.test.mjs tests/spec-forms.test.mjs tests/form-logs.test.mjs`; `npx tsc --noEmit`; eslint op gewijzigde bestanden | 0 | 45/45; geen type- of lintfouten |
| 2026-11-27 | idem | `supabase migration up --local`; pgTAP `050_incident_severity_scale.pgtap.sql` | 0 | `202611270002` toegepast; 4/4 |
| 2026-11-27 | `532b278` + V5-02 | `supabase migration up --local`; pgTAP `051_workforce_record_ids.pgtap.sql` | 0 | eerste poging: deadlock op TRUNCATE door gelijktijdige dev-server (poort 3000); herhaling 7/7 |
| 2026-11-27 | idem | `node --test tests/form-logs.test.mjs tests/records-archive.test.mjs`; `npx tsc --noEmit`; eslint gewijzigde bestanden | 0 | 11/11; schoon |
| 2026-11-27 | `2606003` (werkboom) | `supabase test db` op opgewaardeerde DB | 1 | 49/51 bestanden. `037` 11–15 faalden: fixture maakte een nieuw incident met "Minor", door v5 r21 terecht geweigerd → fixture naar "Level 1 - Minor" (bron: `HSE Incident Registration` r21 E). `002` zonder plan: los herhaald groen; oorzaak gelijktijdige `npm test`-build/dev-server, niet reproduceerbaar |
| 2026-11-27 | idem | `npm test` (productiebuild + 371 tests) | 1 | 370/371: `expectedSchemaVersion` in `lib/release.ts` → `202611270003` |
| 2026-11-27 | werkboom met fixes | `supabase db reset` (schone installatie) → `db lint --level error` → `supabase test db` | 0 | lint schoon; 51 bestanden, 1018 assertions groen |
| 2026-11-27 | idem | `npm test`; `npm run test:design`; `npx tsc --noEmit` | 0 | 371/371 incl. build; 9/9; schoon |
| 2026-11-27 | idem | `node tests/e2e/seed-local-fixtures.mjs` na reset | 0 | lokale fixtures hersteld |
| 2026-11-27 | idem | pgTAP 050 uitgebreid: oud incident met "Major" blijft bewerkbaar zolang de ernst gelijk blijft (`spec_violations` met `p_old`) | 0 | 5/5 |
| 2026-11-27 | `68ffa94` + V5-06 | `db reset` → `db lint` → `supabase test db`; reseed | 0 | 52 bestanden, 1029 assertions; lint schoon; fixtures hersteld |
| 2026-11-27 | `f34f8c9` (build bevat ook ongecommitte wijzigingen van een ander proces in `document-register.tsx`) | `next build` + `next start -p 3100`; Playwright `desktop-office`, `CODECO_E2E_REQUIRED=1`, lokale fixtures: `inspection-workflow`, `sheet-forms`, `popup-stacking`, `v5-link-first` | 0 | 19/19 groen (eerste run 17 + 2 overgeslagen door ontbrekende Supabase-env in de runner; herhaald met env: 2/2) |

## Werkomgeving

Tijdens deze run wijzigde een ander proces in dezelfde checkout `apps/web/app/document-register.tsx` en `apps/web/tests/e2e/compliance-viewer.spec.ts` (Rapid Verify-terrein, V5-10). Die bestanden zijn niet door deze run aangeraakt of gecommit. Deze run voerde twee keer `supabase db reset` uit op de gedeelde lokale stack en zaaide daarna de fixtures opnieuw. Volgende batches horen in een eigen worktree en een eigen databank zodra het andere proces actief blijft.

## Uitrolbesluiten

Productie, push, merge en uitrol zijn in deze run niet uitgevoerd; daarvoor is aparte autorisatie nodig.
