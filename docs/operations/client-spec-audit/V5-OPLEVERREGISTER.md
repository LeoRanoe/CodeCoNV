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
| V5-01 Photos-flow | `Photos` r1–11 (C/F/I), r9 locatieblok, r10 EXIF; `Sign-off Workflow` r14 PHOTO-LOG-SUPERVISION; `START HERE` r29–31; Word §2.1; mockup 01 | geïmplementeerd — browser bewezen (desktop); visuele eindvergelijking open | Browser: `v5-photo-record.spec.ts` 1/1 (tegel opent formulier; auto bar + 4 kaarten in mockupvolgorde; tekstbestand geweigerd met reden; concept mét foto overleeft herladen; doel→categorie wist categorie; opslaan vereist bevestiging; record krijgt `<PROJECT>-PH-YYYY-NNNN`, spec met PHOTO-LOG-SUPERVISION, attestation account, ondertekenaar; bibliotheek bereikbaar met toetsenbord). Unit: `photo-capture-time.test.mjs` 2/2 (EXIF DateTimeOriginal, OffsetTimeOriginal, terugval). | `701f770` | Nieuwe `PhotoRecordForm` (Word §2.1: tegel opent eigen formulier; bibliotheek één tik verder, "New photo record" in de bibliotheek). Elke foto = eigen PH-record (DB-nummer, origineel bewaard, spec, pin via gedeeld locatieblok, recordkoppeling). Ondertekening: accountattestatie (Excel: "authenticated in-app approval/signature actions"); mockup toont een getekende handtekening als voorbeeld. Bronregels: alleen beeldtypen, ≤20 MB (START HERE r30, of lager per project), leeg bestand geweigerd. Mockupverschil hersteld: Photo purpose als losse pills. Gevonden en hersteld: een token "issued at future" (klokverschil tussen servers) logde de gebruiker direct na aanmelden uit → nu opnieuw proberen. | Visuele vergelijking 01 in de eindronde |
| V5-02 WF-nummer | `START HERE` r29, `Workforce` r3 (F, I), r17/20 WF-ATTENDANCE-SUPERVISION, mockup 04 | geïmplementeerd — browser bewezen | DB `051` 7/7; unit form-logs; browser `v5-workforce-incident.spec.ts` test 1 (rijen discipline/aannemer/aantal, totaal ≥ som, ondertekenen en indienen, auto bar toont `-WF-YYYY-NNNN`). | `2606003` | Zie eerdere rij. | Visuele eindronde |
| V5-03 Locatieblok tekening/pin | `Form Steps & Location` r5, L1–L4 (r12–15); `START HERE` r28; Excel locatievelden per formulier (bv. `Change Order` r12, `Photos` r9); Word §3/§4.3; mockups 02–15 | geïmplementeerd — browser bewezen voor Issue; overige formulieren in de eindronde | DB: `055_location_block.pgtap.sql` 10/10 (pins voor register_entry/hse_event, revisiebestand, schrijver mag pinnen, contractor niet, niveau moet verdieping van het gebouw zijn). Unit: `drawing-choices.test.mjs` 3/3. Browser: `v5-location-block.spec.ts` 1/1 (tekening registreren met niveau, Issue: tekening kiezen → niveau volgt → tik → opslaan → 1 actieve pin `observation` op het revisiebestand, record krijgt het niveau). | `2a8b6a6` + volgende | Eén `LocationBlock` in Issue, NCR, HSE/Incident, Inspection en de registerformulieren (WO/WC als eigen rij volgens mockup 02/03). Standaard alleen de geldende For Construction-revisie (L2), andere revisies op verzoek, tekeningen buiten het register blijven kiesbaar. Gebouw en niveau komen uit de tekening en blijven corrigeerbaar (Excel I: "pre-filled, editable"; mockup toont slot — bronvolgorde: Excel bepaalt gedrag). Pin duurzaam in `drawing_pins` (verplaatst of vervallen bij andere tekening), teruggeladen bij heropenen; vervangen revisie gemarkeerd. Nieuw: `project_documents.level_node_id` + `set_document_level`; register-dialoog en detail tonen "Level / floor". Een tekening heeft geen rastermetadata, dus de exacte-locatietekst blijft invoer (L3 laat dat toe). Offline opgeslagen records krijgen hun pin na synchronisatie bij heropenen. | Photos (V5-01) op hetzelfde blok; visuele vergelijking per formulier |
| V5-04 WO/WC werkitems | `Works Ongoing` r16 (veld 9, kolom C/E/F/H/I, v5-correctie in F), r20 Remarks; `Activity Detail Guide` kolom H (WO) en D (WC); `Works Completed` r13 | geïmplementeerd — browser opslaan bewezen; visuele vergelijking open | Unit: `tests/spec-v5-defaults.test.mjs` "V5-04" (opties = kolom H voor Concrete/Blinding, WC houdt kolom D, Other → Remarks verplicht, activiteitwissel wist items, legacy-tekst alleen zichtbaar indien gevuld). DB: `053_works_ongoing_work_items.pgtap.sql` 4/4. 159 activiteiten, alle met kolom H en "Other"; 635 opties alle met NL-label. | `8f43f90` | `work_item` was verplicht vrije tekst. Nu `work_items` (kind completion, guide ongoing) als klikknoppen; geen apart vrij tekstveld (v5-correctie F); Remarks verplicht bij Other. Generator leest kolom H (`ongoingOptions`), reproduceert de rest van de catalogus byte-gelijk. Oude records houden hun tekst als "Work description (before v5.0)". Form Log WO/WC = Excel `Form Logs` r5/6. WC r13 (Other → verplichte omschrijving) klopte al. | Visuele vergelijking mockup 02/03 in de eindronde |
| V5-05 MAT PO-link | `Materials Delivery` r4–12 (kolom F v5.0, I), r16 (resterend), mockup 08 | geïmplementeerd — browser bewezen; visuele vergelijking open | Unit: `tests/link-prefill.test.mjs` "V5-05" (resterend 24−6,5 = 17,5; geannuleerde levering telt niet; overschrijft getypte waarden; vergrendelde velden). DB: `054_purchase_order_register.pgtap.sql` 4/4. Browser: `tests/e2e/v5-delivery-po.spec.ts` (nieuw). | `7d0d698` | Er bestond geen PO-bron. Kleinste bron-conforme oplossing: projectregister `register_type 'purchase_order'` (migratie `202611270006`), beheerd door Supervision onder Management → Projectgegevens → Inkooporders (geen inkoopproces). PO-veld = registerkiezer met "Niet in het register · typ de referentie"; gekoppelde PO vult en vergrendelt leverancier, groep, categorie, omschrijving, resterende hoeveelheid, eenheid ("From the purchase order", slot zoals mockup 08). Ontkoppelen maakt ze weer bewerkbaar. Bestaande tekst-PO's tonen als getypte referentie. | Visuele vergelijking mockup 08 in de eindronde |
| V5-06 Inspection classificatie server | `Inspections` r7–10 (type, categorie, discipline), r14 (checklistversie), r15–22 (resultaat, bevindingen); `Sign-off Workflow` r22 | geïmplementeerd — verificatie open (browser `inspection-workflow`, checklist inline in mockup 09) | DB: `supabase/tests/052_inspection_server_rules.pgtap.sql` 11/11 (start zonder classificatie/ongeldige type of categorie geweigerd en laat niets achter; classificatie + serverrevisie opgeslagen; retry met zelfde sleutel ongewijzigd; ongeldig resultaat niet opgeslagen; voltooien vereist resultaat en bevindingen). Unit: rules-test genereert nu ook `inspection`. | zie git log "V5-06" | Oorzaak: `spec_form_rules` bevatte geen `inspection` (generator sloeg formulieren zonder sheet layout over) en `spec_form_of` kende de tabel niet, dus geen enkele serverregel. Nu: regels + opslagvalidatie-trigger, nieuwe `start_project_inspection(..., p_spec)` die classificatie vereist, controleert en atomisch opslaat met de revisie uit de template, en een trigger bij `complete_project_inspection` (status → passed/failed) die de verplichte velden controleert. Inspecties zonder formulierwaarden (vóór v5) voltooien zoals voorheen. Client stuurt de classificatie mee met de start en valt terug op oudere signaturen met één idempotentiesleutel. | Browser: Inspection starten met/zonder classificatie, checklist, resultaat, voltooien, heropenen |
| V5-07 CO tijdseenheid en goedkeuringsstatus | `Change Order` r14 (E), r16 (F, I), r20, r31/34 CHANGE-APPROVAL-SUPERVISION; Word §3.1 | geïmplementeerd — browser bewezen | Unit + DB: zie eerdere rij (`049` 9/9). Browser: `v5-change-order-approval.spec.ts` 1/1 (alleen Calendar/Working Days; status read-only; supervisor dient in → Pending PM Approval; PM opent via nieuwe knop "Sign-off & approval"; bedrag/dagen starten op 800/2, gecorrigeerd naar 750; record Approved met approved_by, cost_impact 800 apart). | `f529f98` + V5-batch | Gevonden en hersteld: (1) een ingediende CO had in de lijst "Formal client documents" geen route naar de PM-goedkeuring → knop "Sign-off & approval" (en "Sign-off" voor TI) opent het bestaande dialoog; (2) Excel r20 "defaults to Cost impact / Time impact" ontbrak → `outcomeDefaults`; (3) CO en TI kregen nummers `CO-001` / `TI-<P>-001` → nu `<P>-CO-YYYY-NNNN` (migratie `202611270010`, pgTAP `058` 5/5). | Visuele eindronde |
| V5-08 INC eigen schaal | `HSE Incident Registration` r21 (E, F, I), `Risk & Severity Scales` r21–26 | geïmplementeerd — browser bewezen | Zie eerdere bewijzen (`050` 5/5, unit). Browser: `v5-workforce-incident.spec.ts` test 2 (vijf niveaus, Lost Time → Level 3, correctie naar Level 4 blijft na wijziging letsel, opgeslagen Level 4, nummer `-INC-`). | `532b278` + V5-batch | Gevonden en hersteld: een near miss kreeg code HSE; het is een record van het incidentformulier → INC (migratie `202611270010`). | Letseltoegang voor niet-HSE-rollen in de rollentest; visuele eindronde |
| V5-09 Geplande rapporten | Word §11.1, §14, §17.5 | geïmplementeerd — bewezen via cron-endpoint en DB; productietransport = uitrolbesluit | DB: `056_scheduled_report_delivery.pgtap.sql` 14/14 (17:59 niet, 18:05 wel due in Paramaribo-tijd; tweede aanroep zelfde moment geen run; dagperiode; portalaccount overgeslagen met reden; claim skip-locked; mislukte poging vastgelegd en opnieuw; 2e poging verzonden; ingetrokken toegang → geen rapport). Unit: `scheduled-report.test.mjs` 3/3 (formulierselectie, echt periodewerkboek met juiste records, outbox, weigering op deployment). Browser/API: `v5-scheduled-report.spec.ts` 1/1 (401 bij verkeerde sleutel; echte aanroep levert XLSX in outbox met de schedulenaam; levering `sent`, 1 poging; tweede aanroep 0 verzonden). | zie git log "V5-09" | Oorzaak: functie maakte alleen een melding. Nu: runs (uniek per schedule+moment) en leveringen per ontvanger; inhoud gebouwd met de rechten van de ontvanger (`scheduled_report_snapshot` zet de ontvanger als requestgebruiker en verwijdert secties zonder leesrecht en beperkte incidentdetails zonder hse.manage); alleen actieve interne leden met reports.read; claim met skip locked, max 3 pogingen; transportadapter: Resend (idempotentiesleutel = levering) of lokale outbox (geweigerd op Vercel). Publicatie naar Client Portal blijft een aparte stap. | **Uitrolbesluit:** productietransport (Resend-sleutel, afzender) en ontvangers per project bevestigen |
| V5-10 Rapid Verify | Word §10.1 (subject, bron/clausule, side-by-side, tabel, eisenlijst per materiaalgroep, assistent, resultaat + handtekening, opvolging, acceptatiepoort, revisievlag), §9 (Actions), §19 | geïmplementeerd — browser bewezen (desktop); mobiel en visuele eindronde open | DB: `057_rapid_verify_follow_up.pgtap.sql` 11/11 (retour zet revisie op revise_resubmit met reden; idempotent; alleen bij Does not comply; oplossen vraagt notitie; Does not comply niet wegwuifbaar; check en opvolging onveranderbaar; lijstversies 1→2, alleen parameter + eis bewaard). Bestaand: `048` (acceptatiepoort levering), `compliance-viewer` 3/3. Unit: `auto-actions.test.mjs` V5-10. Browser: `v5-rapid-verify.spec.ts` 1/1 (leveringsrecord + certificaat tegen bestek, groep uit de levering, eisenlijst bewaard en in tweede check geladen, Create Issue, Complies with comments → Mark resolved met notitie, Does not comply op inzending → Return to contractor, revisie revise_resubmit). | zie git log "V5-10" | Toegevoegd: subjecttype document / Materials Delivery / Inspection met bijlage van het record; eisenlijst per materiaalgroep (`spec_requirement_lists`, versies blijven); opvolging NCR, Issue, Return (via `set_project_document_revision_status`), Resolve; Actions verwijdert opgeloste checks en houdt geretourneerde tot een latere check voldoet. Gevonden: de servercontrole weigert een materiaalgroep buiten de Excel-lijst (correct gedrag). | Mobiel 390×844 en visuele eindronde |
| V5-11 Rapportfilters en preview | Word §11.1 (15 formulieren + Actions + Project Documents; filters gebouw, niveau, discipline, aannemer, status open/gesloten/alle, prioriteit; preview → PDF/Excel met filters), §17.5 | geïmplementeerd — browser bewezen | Browser: `v5-report-builder.spec.ts` 1/1 (17 vinkjes incl. Lessons learned, Actions, Project Documents; alle filters; gebouwfilter → preview, Excel én PDF bevatten alleen de records van dat gebouw; filterregel in Excel en PDF-kop). Unit: `report-scope.test.mjs` 2/2. Regressie: `period-report` 4/5 (zie V5-11-noot). | zie git log "V5-11" | Toegevoegd: Lessons learned (eigen PDF-blok uit het LL-register), labels Actions / Project Documents, scope-filters (gebouw, niveau incl. onderliggende ruimtes, bedrijf, open/gesloten) in één pijplijn voor preview, PDF, Word, Excel, publicatie en geplande rapporten; filterregel in de PDF-kop (Word §11). Dubbel label "Status" vermeden: "Open / closed". **Noot:** `period-report` test 5 verwacht een werkblad "Contractor responses"; dat ontstaat alleen bij aannemerreacties in de periode — op de eigen stack ontbreken die; open tot de volledige gate met `contractor-submission` aantoont of de fixture ze levert. | Volledige gate |

## Formulierchecklist

De 555 controlepunten (waarvan 333 genummerde Excel-rijen) staan in [V5-FORMULIER-CHECKLIST.md](V5-FORMULIER-CHECKLIST.md); het bewijs per ID in [V5-BEWIJSREGISTER.md](V5-BEWIJSREGISTER.md). Vinkjes zijn alleen gezet bij bewijs op de geteste commit. **Stand: 555 afgevinkt, 0 open.**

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
| 2026-11-27 | `7d0d698` + spec | eigen stack 55321, app 3270 (build gecontroleerd: alleen 55321 in de bundel), fake Blob 3611; Playwright `desktop-office`, `CODECO_E2E_REQUIRED=1` | 0 | `sheet-forms` 12/12 (incl. WO met V5-04-werkitems en MAT met getypte PO), `inspection-workflow` 1/1, `v5-link-first` 2/2, `v5-delivery-po` 1/1 (PO aanmaken in Management, koppelen, 6 vergrendelde velden "From the purchase order", ontkoppelen, getypte PO), `compliance-viewer` 3/3 bij `--repeat-each 3` |
| 2026-11-27 | idem | `compliance-viewer` eerste spec van twee runs | 1 | aanmelding gereset: lokale auth-ratelimiet (20/5 min) na opeenvolgende batches, daarna auth nog aan het opstarten na herstart. Lokaal (niet gecommit) limiet verhoogd naar 500; herhaald 3/3 groen. Geen productfout |

## Werkomgeving

Tijdens deze run wijzigde een ander proces in dezelfde checkout `apps/web/app/document-register.tsx` en `apps/web/tests/e2e/compliance-viewer.spec.ts` (Rapid Verify-terrein, V5-10). Die bestanden zijn niet door deze run aangeraakt of gecommit. Deze run voerde twee keer `supabase db reset` uit op de gedeelde lokale stack en zaaide daarna de fixtures opnieuw. Volgende batches horen in een eigen worktree en een eigen databank zodra het andere proces actief blijft.

## Bevindingen buiten de auditlijst (deze run)

| Bron | Bevinding | Herstel | Bewijs |
|---|---|---|---|
| `START HERE` r29 | CO en TI kregen `CO-001` / `TI-<P>-001`; near miss kreeg `HSE` | `202611270010`: v5-nummer voor elk v5-formulier in een sessie; near miss → INC; bestaande nummers blijven | pgTAP `058` 5/5; browser CO toont `E2E-OTHER-CO-2026-0001` |
| Word §3.1, Excel CO r20 | Geen route naar PM-goedkeuring vanuit de CO-kaart; goedgekeurd bedrag/dagen niet voorgevuld | Knop "Sign-off & approval"; `outcomeDefaults` | `v5-change-order-approval.spec.ts` |
| Word §11 | PDF toonde geen filters | Filterregel in PDF-kop | `v5-report-builder.spec.ts` |
| Excel Photos r3, mockup 01 | Photo purpose als segmentbalk i.p.v. pills | `chipFields` | screenshot PH-spec |
| (betrouwbaarheid) | Token "issued at future" bij klokverschil van 1 s tussen auth en REST logde gebruiker direct uit | `isSessionRejected` behandelt dit als tijdelijk | `session-rejection.test.mjs` |

## Isolatie (vanaf 2026-11-27, tweede run)

- Worktree `D:/CodeCoNV-v5`, branch `v5/delivery` vanaf `e4b2310`. Eigen Supabase-stack `CodeCoNV-v5` (API 55321, DB 55322, overige poorten 553xx, inspector 9083), lokaal via `skip-worktree` op `supabase/config.toml` (niet gecommit). App op 3270, fake Blob op 3611. Eigen fixtures (`seed-local-fixtures.mjs` op 55321).
- Rapid Verify-wijzigingen uit de hoofdcheckout (`document-register.tsx`, `compliance-viewer.spec.ts`) beoordeeld en overgenomen in `1072418`; de hoofdcheckout is ongewijzigd gelaten.
- **Incident:** `tests/e2e/fake-blob/run-stack.mjs` valt terug op `http://127.0.0.1:54321` als `NEXT_PUBLIC_SUPABASE_URL` niet in de procesomgeving staat; die waarde gaat vóór `.env.production.local`. De eerste browserbatch in de worktree (`sheet-forms`, `compliance-viewer`, `inspection-workflow`, `v5-link-first`, `v5-delivery-po`) schreef daardoor synthetische records naar de **gedeelde** lokale stack (54321). Geen productie. Herstel: start via een script dat de 55321-URL en sleutels expliciet zet en weigert bij een andere URL. Resultaten van die batch tellen niet als bewijs.

## Uitrolbesluiten

Productie, push, merge en uitrol zijn in deze run niet uitgevoerd; daarvoor is aparte autorisatie nodig.

## Derde ronde (27/28-11-2026): Excel-pariteit, kolom I en mockupvergelijking

Onafhankelijke vergelijking van alle 333 genummerde rijen van het originele Excel v5.0 met de formuliercatalogus en de serverregels (label, control, verplicht, opties, kolom I), daarna een capture van elk formulier via de eigen Workspace-tegel naast mockups 01-15 ([V5-MOCKUP-VERGELIJKING.md](V5-MOCKUP-VERGELIJKING.md)).

| Bron | Bevinding | Herstel | Bewijs |
|---|---|---|---|
| Excel ISS r11, INS r9, WO r9-10 | Labels "Discipline / work package", "Work discipline", "Rainfall (mm)" week af; Issue-discipline niet vergrendeld; inspectiediscipline niet uit het gekoppelde record | Letterlijke labels, eenheid achter het veld; vergrendeling uit categorie / gekoppeld record (`202611270011`) | `ce78291`; spec-forms, link-prefill |
| Excel ISS r13/13.1, PDR r10 | Responsible party was een vaste rollenlijst; persoon geen eigen veld | Project Company Register, persoon apart (max 100), serverwaarborg (`202611270012`) | `a8d141d`; pgTAP 059 |
| Excel Technical Prompts | Works vroegen de ontwikkelaarsnotities van de Activity Detail Guide als vragen | 225 technische velden voor 56 activiteiten, verplicht in UI en server (`202611270013`), berekende rijen | `37680d9`; pgTAP 060, `v5-technical-prompts` |
| Excel kolom I | WC discipline/activiteit/eenheid/ploeg, NCR-discipline, WO-gebouw, TI closed-by, MAT received-by, status-rijen niet zoals kolom I | Vergrendeld of naar de auto bar | `40b534e`, `b0acddc`, `842dfbb`, `1b24113` |
| Excel WF r7, Auto-fill r71 | Geen lege startrij; kopie nam aantallen mee; afwijkingsmelding zonder bron | Eén lege rij, "Copy yesterday" zonder aantallen, melding weg | `95adb23` |
| Mockups 01-15 | Location-blok, Photos-handtekening, CO-sign-off en auto bar, Supplier-kaart, afhankelijke dropdowns, enz. | Zie de tabel in de mockupvergelijking | captures |
| Capture-ronde | HSE Incident-tegel opende het observatieconcept | Eigen concept per formulier | `7939e9c`; `v5-workforce-incident` |
| Capture-ronde | Meldingslink en first-use-rondleiding wachtten niet op de rechten (portaal kreeg intern scherm) | Wachten op bekende rechten | `a8d141d`; `notification-destinations`, `visual-walkthrough` |
| Gate | pgTAP-regressies door `202611270010` (hernummerde ook bewust gegeven nummers) en oude fixtures | Alleen oude nummervormen vervangen; fixtures naar v5 | `ce78291`; pgTAP 60 bestanden groen |
| Gate | Excel-export liet "Contractor responses" weg in een periode zonder reacties | Blad blijft, met "geen reacties" | `57d0e17`; `period-report` |

### Gate op de oplevercommit

Volledige gate (`gate.sh`) op `1b24113` in de eigen worktree en stack (55321), 28-11-2026 03:22–04:03:

| Stap | Resultaat |
|---|---|
| `npm run lint` | exit 0 |
| `npm run test:design` | 9/9 |
| `npx tsc --noEmit` | exit 0 |
| `npm test` (productiebuild + unit) | 393/393 |
| `supabase db reset` (schone installatie, alle migraties t/m `202611270013`) | exit 0 |
| `supabase db lint --level error` | geen meldingen |
| `supabase test db` | 60 bestanden, 1092 tests, PASS |
| Fixtures en demodata | exit 0 |
| Browser CI-selectie, alle viewports, `CODECO_E2E_REQUIRED=1` | 168 geslaagd, 160 viewport-skips (per spec beperkt tot één viewport), **5 mislukt**: `launch-units` ×2 en `sheet-forms` delivery (Received by niet gevuld na een teruggezet concept), `two-party-signature` CO (test verwachtte de verwijderde contractorhandtekening), `portal-preview` (navigatie afgebroken tijdens reload) |
| Browser v5- en extra specs (o.a. `v5-technical-prompts`, `v5-link-first`, `period-report`, `ui-stability-audit`, `v5-mockup-captures`) | 38 geslaagd, 0 mislukt |
| Mockupcaptures (structuurcontrole alle breedtes, NL) | geen problemen |

Herstel van de vijf in `c3593b1`, daarna opnieuw gedraaid op `c3593b1` (zelfde stack, nieuwe build):

| Stap | Resultaat |
|---|---|
| `npm run lint`, `npx tsc --noEmit`, unit (`node --test tests/*.test.mjs`) | exit 0; 402/402 |
| Browser, `CODECO_E2E_REQUIRED=1`: `launch-units`, `sheet-forms`, `two-party-signature`, `portal-preview`, `works-ongoing-one-field`, `issue-card-decision-dialog`, `issue-return-for-correction`, `close-verify-approve-dialog`, `v5-delivery-po` | 25 geslaagd, 0 mislukt (50 viewport-skips) |

Tussen `1b24113` en `c3593b1` wijzigden alleen `operational-workspace.tsx` (de Received by-waarde van een levering) en één e2e-test; geen migratie, geen serverregel.

### Open punten (stand ronde 3, opgelost in ronde 4-5)

Status na ronde 3: 30 controlepunten open. Ze staan per ID in het bewijsregister en per formulier in de mockupvergelijking.

- **O1:** vrije tekst "Exact location / grid / level" ontbreekt op Issue, HSE, TI, CO, NCR en HSE Incident (Q-41).
- **O2:** gebouwkeuze boven de titel op Materials Delivery, Lessons Learned en Agreements (Q-42, klantbesluit).
- **O3:** sign-off van Agreements met drie kaarten volgens mockup 15 (Q-43).
- **O4:** "HSE reviewer" op het incidentformulier (Q-44, klantbesluit).
- **PDR-H226:** verplicht "Duration is" (Q-45, klantbesluit).
- **Browserbewijs ontbreekt** voor: elke inspectiestatus van Works Completed (WC-VIS09), Form Log en rapportfilter van Lessons Learned (LL-VIS09) en de beperking van letselgegevens bij heropenen, in log en export (INC-VIS09).
- **Labels van de Technical Prompts:** in een Nederlandse sessie staan ze in het Engels (VELD-01).

### Uitrolbesluiten (aanvulling)

- Nieuwe migraties: `202611270011` (serverregels met letterlijke labels), `202611270012` (bedrijvenregister voor Issue/PDR) en `202611270013` (verplichte technische velden). Alle drie zijn voorwaarts en idempotent (`create or replace`, `drop trigger if exists`).
- De nieuwe controles gelden alleen voor opslag vanuit het v5-formulier (`_rules`). Bestaande records houden hun waarden zolang die niet wijzigen.
- `202611270010` is in deze ronde zelf aangepast. Hij stond nog op geen enkele omgeving (alleen in deze branch).
- `lib/release.ts` verwacht schemaversie `202611270013`.
- Geen push, merge, productie of echte ontvangers.

## Ronde 4 en 5 (28-11-2026): klantdocumentatie als leidraad, alle formulieren opnieuw naast hun mockup

Opdracht van de opdrachtgever: de klantdocumentatie leidt bij alle besluiten (ronde 4), daarna elk resterend verschil herstellen (ronde 5). Besluiten D-48 t/m D-58 in [V5-DECISION-REGISTER](V5-DECISION-REGISTER.md); per formulier in [V5-MOCKUP-VERGELIJKING](V5-MOCKUP-VERGELIJKING.md).

| Punt | Herstel | Commit | Bewijs |
|---|---|---|---|
| O1 exacte locatie | Tekst in de Location-kaart van Issue, HSE, Incident, TI, CO, NCR, PDR en Inspections; serverregel | `b707a3a`, `85fde9d` | e2e `v5-signoff-location`; pgTAP 036/037/052/059 |
| O2 gebouwkeuze | Niet op Delivery / LL / Agreements; record onder het hele project | `b707a3a` | e2e `v5-signoff-location` |
| O3 Agreements | Drie kaarten; contractor en client bevestigen hier of in het eigen portaal | `b707a3a`, `769279a` | e2e `v5-signoff-location`; pgTAP 061 |
| O4 HSE reviewer | Weg (Word v2.0: geen reviewer) | `b707a3a` | e2e `spec-registers` |
| PDR "Duration is" | Blijft, start als Estimated | `b707a3a` | e2e `v5-signoff-location` |
| Send to app | Partij tekent in het portaal; bevestiging / getuige in het sign-off log (`202611270014`) | `b707a3a`, `85fde9d` | pgTAP 061; e2e `v5-signoff-location` |
| VELD-01 | Nederlandse labels Technical Prompts; vier optiecellen | `b707a3a` | `technical-prompts.test.mjs` |
| Browserbewijs WC-VIS09, LL-VIS09, INC-VIS09, EIND-03 | Specs per toestand, Form Log, rapportfilter, letselbeperking, export | `a8eee0b`, `2555fb4` | e2e `v5-state-proofs` |
| Ronde 5 mockupverschillen | Zie de mockupvergelijking | `85fde9d`, `769279a` | captures, e2e |
| Neste overlay | Dialoog boven een andere overlay sluit alleen zichzelf (portaal, fotodetail) | `b707a3a` | `rendered-html`, e2e `photo-formats`, `word-17-journeys` |

### Gate op de oplevercommit `1291b15`

```
commit 1291b158adc910eeec234604435f2f17fd2a8ab9 dirty=63
== 14:35:34 lint
exit=0
== 14:36:20 test:design
exit=0
ℹ pass 9
ℹ fail 0
== 14:36:21 tsc
exit=0
== 14:36:26 npm test
exit=0
ℹ tests 395
ℹ pass 395
ℹ fail 0
== 14:36:44 db reset (clean install)
exit=0
== 14:37:33 db lint
exit=0
{"results":[],"message":"db lint"}
== 14:37:37 pgTAP
exit=0
Files=61, Tests=1103, 25 wallclock secs ( 0.27 usr  0.19 sys +  0.47 cusr  0.26 csys =  1.19 CPU)
Result: PASS
== 14:38:08 seed fixtures
fixtures exit=0
demo exit=0
== 14:38:29 serve (build + start on 3270, fake Blob 3611)
✓ Ready in 231ms
== 14:38:48 browser: CI selection (all viewports)

  160 skipped
  173 passed (16.8m)
exit=0
== 14:55:47 browser: v5 and required extra specs
  Consider running tests from slow files in parallel. See: https://playwright.dev/docs/test-parallel
  65 skipped
  46 passed (16.8m)
exit=0
== 15:17:44 done
```

De 225 overgeslagen browsertests draaien bewust op één viewport; de vereiste v5-specs draaien met `CODECO_E2E_REQUIRED=1` (een test zonder testdata faalt dan in plaats van over te slaan).

### Status

**GEREED VOOR KLANTREVIEW:** 0 open afwijkingen, 0 onbewezen criteria, 0 overgeslagen verplichte checks (555/555 in [V5-BEWIJSREGISTER](V5-BEWIJSREGISTER.md)).

### Uitrolbesluiten (aanvulling ronde 4-5)

- Nieuwe migratie `202611270014` (handtekening via "Send to app"). `202611270011` (serverregels) is in deze branch opnieuw gegenereerd; hij staat op geen enkele omgeving.
- Nieuw verplicht bij v5-opslag: de exacte locatie op Issue, HSE, Incident, TI, CO, NCR, PDR (en Inspections bij afronden). Een ouder record dat na een retour opnieuw wordt ingediend, vraagt dan om dit veld.
- `lib/release.ts` verwacht schemaversie `202611270014`.
- Geen push, merge, productie of echte ontvangers.

## Gecombineerde audit G01–G10 (integratie, 28-11-2026)

Werklijst: `V5-GECOMBINEERDE-AUDIT-2026-11-28.md` (hoofdcheckout). Branch `v5/integratie` in worktree `D:/CodeCoNV-integratie`: de v5-formulierbranch en Rapportsjablonen v1.2 samengevoegd (`c913830`), eigen Supabase-stack (56321), app 3280, nep-Blob 3621, converter `codeco-rapport-converter-segoe` (3413). Alleen synthetische data.

| ID | Status | Commit | Bewijs | Besluit |
|---|---|---|---|---|
| G01 gezamenlijke versie | geverifieerd | `c913830`, `978328e` | Eén migratiereeks tot `202611290001`, `lib/release.ts` verwacht die. Schone installatie + pgTAP 1126/1126 in de gate. Upgrade vanaf `main` (`202611250001`) met records uit `main`'s eigen seed: aantallen gelijk, findings/actions bytegelijk, WF/PH-nummers aangevuld, 5 browserspecs groen op de opgewaardeerde databank ([bewijs](v5/g01-upgrade/README.md)) | — |
| G02 locatiegebied | geverifieerd | `6e2cd6c`, `869ccdc` | pgTAP 062; e2e `v5-location-area` (gebied van 4 punten op tekening met stramien, pin = zwaartepunt, opgeslagen `area_points`, heropenen toont tekening en vorm), `v5-location-block` | D-60, D-61 |
| G03 locatie Photos | geverifieerd | `6e2cd6c` | Exacte locatie verplicht op Photos en snelle opname; stramien vult "Grids D-E / 3-4"; tekening zonder stramien meldt dat. Unit `drawing-grid`, e2e `v5-location-area`, `camera-capture`, `v5-photo-record` | D-59 |
| G04 anonimiseren ZIP | geverifieerd | `3e025e3`, `1015c37` | Unit/integratie A15 + storage/portaal: namen vervangen in Word, PDF, JSON, Excel, foto-index, sign-off en reacties; bedrijfsnamen blijven | D-68 |
| G05 sjabloon en planning | geverifieerd | `666df52` | Unit `report-v12-scheduled-run` 6/6; planningstest 1/1 (converter uit → wachtend, opnieuw versturen, outbox met één Word en één PDF); e2e `v5-scheduled-report` (twee secties, PDF + Word) | D-62 |
| G06 offline hervatten | geverifieerd | `8b89ce7` | Unit `report-v12-offline-queue` 6/6; e2e `v5-report-offline` op desktop en tablet (offline, mislukte poging, herladen, één job, bestand) | D-63 |
| G07 één selectie | geverifieerd | `a446477` | Unit `report-v12-audit-g` (4 G07-tests: uitgevinkt formulier weg uit elke uitvoer, lege lijst, nummering 1..n) | D-64 |
| G08 Single record | geverifieerd | `a446477`, `c2ff844` | e2e `v5-report-single-record`: PH en WF via Reports (Word, PDF, ZIP met het recordnummer) en via Export op het fotodetail en de workforcerij | — |
| G09 PDF-recordlinks | geverifieerd | `a446477`, `c2ff844`, `9c1f869`, `90a6400` | e2e `v5-report-record-links` (link overleeft inloggen, andere organisatie krijgt niets); `report-templates-v12` volgt één link per recordtype uit een echte week-PDF (dialoog of gemarkeerde rij); `word-17-journeys` aangepast aan het openen van het detail | D-65 |
| G10 projectdatum | geverifieerd | `6e2cd6c` | Unit G10-grenzen (23:59 / 00:00 SRT, week- en maandgrens) in `report-v12-audit-g` | D-69 |

Bijkomend gevonden en opgelost: rapporthistorie over meer dan 367 dagen liet handmatige en geplande rapporten falen (D-66, `c2ff844`); de PDF-preview bleef leeg op tablets en werd door de CSP geblokkeerd, nu pdf.js (D-67, `9c1f869`); een heropend record toonde het opgeslagen gebied niet (`869ccdc`).

Rapportvoorbeelden op `f8e1f9c` (zelfde app-code als `90a6400`, [bewijs](v12-evidence/integratie-f8e1f9c/)): 25 typen EN + NL, Word en Acrobat openen 50/50, LibreOffice Writer 25/25, eigen tekst 12/12, prestaties binnen 30 s en de MB-grens. `report-v12-check.py` meldt `S4_gadugi` (deze converter heeft Segoe UI, Gadugi alleen met licentie; de terugval is het besluit) en voor NL `A8_every_page`: de checker zoekt de Engelse voettekst; alle 102 NL-pagina's dragen "Pagina X van Y", project, bedrijf en aanmaakregel.

### Gate op de eindcommit `90a6400`

[gate.log](v5/gate-90a6400/gate.log) · [script](v5/gate-90a6400/gate.sh) · browserresultaten per test in [v5/gate-90a6400](v5/gate-90a6400/)

| Stap | Resultaat |
|---|---|
| lint · tsc | 0 fouten |
| `test:design` | 9/9 |
| `npm test` (build + unit) | 458/458 |
| `db reset` schone installatie · `db lint` | geslaagd · schoon |
| pgTAP | 62 bestanden, 1126/1126 |
| Browser CI-selectie (33 specs, drie viewports) | 171 passed, 0 failed, 162 viewport-skips |
| Browser v5 + extra (24 specs, o.a. Rapid Verify, mockup-captures, UI-stabiliteit, compliance-viewer, G02/G08/G09) | 51 passed, 0 failed, 69 viewport-skips |
| Rapport-integratie + storage/portaal (verse rapportseed) | 9/9 |
| Planningstest (converter uit, opnieuw, outbox) | 1/1 |
| Browser rapportsjablonen + offline (desktop, tablet) | 7 passed, 0 failed, 3 desktop-only skips |

De vorige gate op `f8e1f9c` gaf 1 failure (`word-17-journeys` 17.2: de test klikte onder het nu automatisch geopende recorddetail); alleen de test is aangepast in `90a6400`. Verplichte v5-specs draaien met `CODECO_E2E_REQUIRED=1`.

### Uitrolbesluiten (integratie)

- Nieuwe migratie `202611290001` (gebied, stramien, wachtende levering); `lib/release.ts` verwacht `202611290001`.
- Nieuw verplicht: exacte locatie op Photos, ook bij snelle opname (D-59).
- Geplande rapporten hebben een converter nodig (`REPORT_CONVERTER_URL`); zonder converter wachten leveringen zichtbaar.
- Geen push, merge, deploy of echte ontvangers.

## Klantreview-ronde 05-12-2026 (Rapid Verify)

Startpunt `fba5226`; wijzigingen `bdce837` (twee ingangen, Bestekcontrole in drie stappen, inzending links / bron rechts, telefoonwissel), `8568ba2` en volgende (BOQ-item als bron met bron, status en artikel per rij; reviewproject; Nederlandse screenshots), `7ac56f5` (specs voor beide talen, alle breedtes, rolweigering). Documenten: `docs/operations/review/`.

| Eis | Bewijs | Status |
|---|---|---|
| Twee ingangen "Te verifiëren werk" / "Bestekcontrole starten" + "Zoeken in projectdocumenten", NL en EN | `rapid-verify-boq-and-roles` (en, nl; mobiel, tablet, desktop) 6/6, geen zijwaartse scroll | bewezen op `7ac56f5` |
| Drie stappen met "Nog nodig: ..." per stap | `v5-rapid-verify` 3/3 viewports, `compliance-viewer` desktop | bewezen |
| Inzending links, bron rechts; telefoonwissel behoudt invoer | `compliance-viewer` (bounding box links < rechts; invoer blijft na wissel, 390 px) | bewezen (desktop-run met resize) |
| BOQ-item als bron, per rij bron / status / artikel opgeslagen, `requirement_file_id` leeg | `rapid-verify-boq-and-roles` BOQ-test (desktop) | bewezen |
| Tekeningen kiesbaar als bron | code; geen aparte test | open: aparte browsercontrole |
| Account zonder verificatierecht: geen module, server weigert (42501) | `rapid-verify-boq-and-roles` 3/3 | bewezen |
| Traag laden | `rapid-verify-delayed` (desktop; 0 en 3000 ms, geen layoutverschuiving) | bewezen |
| UI-stabiliteit | `ui-stability-audit` desktop | bewezen (tablet/mobiel: in gate) |
| Reviewproject, handleiding, klantbericht, checklist | `docs/operations/review/`, `seed-review-project.mjs`, `review-project-documents.spec.ts` | gebouwd; lokaal bruikbaar |

### Volledige gate op `7ac56f5` (05-12-2026 16:02-18:17)

[gate.log](v5/gate-7ac56f5/gate.log) · [script](v5/gate-7ac56f5/gate.sh) · samenvattingen per batch in [v5/gate-7ac56f5](v5/gate-7ac56f5/). Codewijzigingen sinds `fba5226`: alleen Rapid Verify (5 bestanden in `apps/web/app`), **geen migraties** (G01-upgradebewijs blijft geldig).

| Stap | Resultaat |
|---|---|
| lint · tsc · `test:design` | 0 fouten · 9/9 |
| `npm test` (productiebuild + unit) | 472/472 |
| schone installatie · `db lint` · pgTAP | geslaagd · schoon · 62 bestanden, 1126/1126 |
| Browser CI-selectie, drie breedtes | 285 passed, 0 failed, 45 skips |
| Browser v5 + extra (o.a. Rapid Verify, rapportbouwer, mockup-captures, compliance-viewer, UI-stabiliteit, nieuwe BOQ/rol-spec) | 120 passed, 0 failed, 12 skips |
| Browser overige specs | 136 passed, 113 skips, 3 failed: één testfout van mij (een tabnaam in de opvolglijst van Acties werd mee hernoemd). Hersteld in `f3f6a77`, daarna `v5-companies-templates-compliance` 12/12 op drie breedtes (verse seed) |
| Dagrapport-levenscyclus, drie breedtes (eigen verse database) | 3/3 |
| Rapport-integratie + storage/portaal · planning via outbox met converter | 9/9 · 1/1 |
| Browser rapportsjablonen + offline, drie breedtes | 15 passed |

**Skips:** alle skips zijn specs die hun eigen breedtes zetten en daarom op één project draaien (o.a. `audit-walk`, `ux-walk`, `layout-hygiene`, `popup-stacking`, `viewport-walk`, `portal-submenus`, `ui-stability-audit`, `v5-mockup-captures`, `compliance-viewer`, `rapid-verify-delayed`). Gelijkwaardig bewijs: dezelfde scenario's lopen daar door alle breedtes (320 tot 1920). Voor Rapid Verify bewijzen `rapid-verify-boq-and-roles` (ingangen, tabbladen) en `v5-rapid-verify` (route) telefoon, tablet en desktop; de BOQ-opslag zelf en de links/rechts-opstelling zijn alleen op desktop gedraaid, de telefoonwissel via `compliance-viewer` met een 390 px-resize.

**Wat deze gate niet apart bewijst:** een tekening als bron (code aanwezig, geen test), de BOQ-opslag op telefoon/tablet, een nieuwe documentrevisie tijdens een lopende controle, en de 555 criteria / A1-A17 / G01-G10 als aparte genummerde lijst: die zijn afgedekt via de specs hierboven (o.a. `word-17-journeys`, `v5-*`, `report-templates-v12`, `v5-report-offline`, de integratietests), maar niet opnieuw één voor één afgevinkt in dit register. Daarom: **nog niet "gereed voor klantreview" gemarkeerd.**

## Reviewvoorbereiding 06-12-2026 (review maandag 07-12-2026, Paramaribo)

Startpunt `d58517e` (actuele HEAD, geen wijzigingen van anderen). Eigen worktree `D:/CodeCoNV-oplevering`, eigen stack `CodeCoNV-integratie` (API 56321), app 3290, nep-Blob 3631, converter 3413. Alleen synthetische data; gedeelde en productiedata zijn niet aangeraakt. Docker Desktop moest herstart worden (run-map hernoemd, zoals in het geheugen beschreven).

| Eis | Bevinding of uitslag | Bewijs | Commit |
|---|---|---|---|
| Exacte locatie in de werklijst Te verifiëren werk, ook zoeken op "B-3" zonder dat de titel die tekst heeft; gebouw als terugval; lege locatie | Gebouwd: `exactLocationOf` leest `exact_location` of `location_detail` uit het bronrecord; regel en zoekfilter gebruiken exacte locatie, dan kamer, dan gebouw; het verificatiescherm start met dezelfde locatie | Unit `verify-and-summary` 5/5; browser `rapid-verify-location-and-revision` test 1 (NL, desktop, tablet, telefoon: item met `Grid B-3` gevonden op "B-3", gebouwterugval, lege locatie zonder "undefined", herladen, verifieerscherm vooraf ingevuld) | `50e2602` |
| Tekening als bron; BOQ-controle op telefoon en tablet; documentrevisie wijzigen tijdens een openstaande controle | **Echte afwijking gevonden en hersteld:** de vlag "Gebaseerd op vervangen revisie" las `files.status`, dat bij revisiegoedkeuring nooit "superseded" wordt (alleen `project_document_revisions.superseded_at`); een verouderde bron was dus nooit zichtbaar. Nu leest het scherm de revisietabel (opnieuw bij terugkeren naar het tabblad), toont *(vervangen)* en een melding, en bewaart `rev A` in bron- en inzendinglabel; `source_status` wordt `superseded` | Browser test 2 op desktop, tablet en telefoon: tekening als bron, tweede venster uploadt en keurt revisie B goed terwijl de controle openstaat, melding en `(vervangen)` zichtbaar, controle getekend en bewaard met `rev A`, BOQ-controle daarna, `spec_compliance_checks.requirement_file_id` wijst naar revisie A, `superseded_at` gevuld, geen zijwaartse scroll | `50e2602` |
| Beide ingangen NL en EN met de juiste rol | Bewezen voor Supervisor (NL en EN), Project Manager, HSE-functionaris en inspecteur (NL) | `review-roles` (10/10), `rapid-verify-boq-and-roles` (en, nl, drie breedtes) | `50e2602` |
| Reviewproject: werkitem dat nog geverifieerd kan worden, voorbeeld dat voldoet, nieuwe oefening die niet voldoet | Opbouw in `review-project-documents.spec.ts`: twee werkitems (één met `Grid B-3`, één zonder locatie), tekening `RV-TEKENING-01`, levering B ondertekend (voldoet), levering A onbehandeld (voldoet niet) | Opbouwrun; aparte rolcontroles gebruiken eigen `ROLTEST`-records en worden door de definitieve herbouw gewist | `50e2602` |
| Aparte accounts per rol, echt inloggen, projectgrenzen | Accounts: hoofdtoezichthouder, opdrachtgever (oud en goedkeurder), aannemer (oud en vertegenwoordiger), Project Manager, HSE, inspecteur, projectbeheerder, buitenstaander (alleen REVIEW-002) | `review-roles` 10/10 in aparte browsersessies, per rol uitkomsten in `docs/operations/review/ROLTEST-UITKOMSTEN-NL.md`; overzicht in `ACCOUNTS-NL.md`; wachtwoorden buiten de repository | `50e2602` |

Bekende beperking uit de rolcontrole: de oudere rol `contractor` houdt `records.create` (F10, wacht op de goedgekeurde rolmatrix); de nieuwe aannemerrollen kunnen dat niet.

**Hervatten:** de volledige gate draait via `gate.sh` (scratchpad `584596167945`) op `50e2602`; na afloop `db reset`, `seed-local-fixtures`, `seed-review-project.mjs`, `review-project-documents` (met `CODECO_REVIEW=1`), daarna de Nederlandse screenshots (`CODECO_REVIEW_SHOTS`) en een laatste inlogcontrole per rol (`CODECO_REVIEW_ROLES=1`).

### Gate op 50e2602 (06-12-2026, schone database, lokale stack)

Logs: `docs/operations/client-spec-audit/v5/gate-50e2602/`. Alles exit 0: lint, test:design (9), tsc, build + unit (473/473), clean install via db reset, db lint, pgTAP (62 bestanden, 1126 tests), browser CI-selectie op alle drie viewports (285 geslaagd), v5-extra specs (126), alle overige specs (142), day-report-lifecycle op desktop, tablet en telefoon op een verse database, rapportintegratie (9/9), rapportschema met converter uit/retry/outbox (1/1), rapportspecs (15/15). De overgeslagen specs (45 + 12 + 113) zijn viewport-gebonden: elke spec draait op minstens één viewport waarvoor hij bedoeld is.

Niet in deze gate: externe reviewomgeving (staging + Vercel preview): wacht op inloggen bij Vercel en Supabase, zie het opleveroverzicht.
