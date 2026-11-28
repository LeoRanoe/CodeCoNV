# CODECO v5 mockupvergelijking

Vergelijking van elk formulier met de klantmockup (`mockups/01-…15-….png` uit de ZIP van 25-11-2026). Elk formulier is geopend via zijn eigen Workspace-tegel, zoals een supervisor het opent, en full page vastgelegd door `apps/web/tests/e2e/v5-mockup-captures.spec.ts`:

- **Leeg concept** op 1440×900, 1366×768, 1024×768, 844×390 en 390×844.
- **Ingevuld concept** (elk zichtbaar veld met een geldige waarde, niets ingediend) op 1366×768 en 390×844.
- **Nederlands**, leeg, op 1366×768.
- **Inspections** ook gestart (checklist, Result en Sign-off), op 1366×768 en 390×844.

De captures staan in [`v5-mockup-captures/`](v5-mockup-captures/). In de repository staan per formulier de lege en ingevulde toestand op 1366×768, de ingevulde op 390×844, de Nederlandse en (Inspections) de gestarte. De overige breedtes (1440, 1024, 844) maakt dezelfde spec bij elke run opnieuw aan; ze zijn wel gecontroleerd. De structuurcontrole van álle captures staat in [`captures-report.txt`](v5-mockup-captures/captures-report.txt): één auto bar, secties 1..n met Sign-off als laatste, en geen zijwaartse scroll. Het rapport meldt **geen problemen** op alle breedtes en in beide talen.

Bronvolgorde: Excel v5.0 beslist velden, labels, opties en kolom I; Word v2.0 beslist navigatie, workflows en rechten; de mockups beslissen de visuele lay-out. Een verschil dat volgens die volgorde of een vastgelegd besluit ([V5-DECISION-REGISTER](V5-DECISION-REGISTER.md)) zo hoort, staat hieronder als **verklaard**.

## Verschillen die voor alle formulieren gelden (verklaard)

- **App-shell:** de bovenbalk (kruimelpad, Take photo, Help, weer, taal, sync, meldingen), de gebruikerskaart in de zijbalk, Open log / New naast de titel en de lijst opgeslagen records onder het formulier. Volgt D-31, D-33 en D-37.
- **Geen '± min'-schatting** in de kop: daar is geen bron voor (D-38). De primaire knop gebruikt het donkere oranje vanwege contrast (D-30).
- **Een ongetekende sign-offkaart** toont "Sign now" in een gestreept vak. De mockups tonen de getekende toestand.
- **Fixtureproject zonder uitgegeven tekening.** De captures tonen daarom "Choose the drawing first". De getekende toestand is bewezen in `v5-location-block`: Building / area en Level / floor "From drawing", vergrendeld, met "Change building or level". Dat geldt ook voor Works ongoing en Works completed.

## In deze ronde gevonden en hersteld

| Formulier | Verschil met mockup of Excel | Herstel (commit) |
|---|---|---|
| 01 Photos | Sign-off was een vinkje; de mockup toont de handtekening van de maker | Taken by · Sign now, één kaart (57d0e17, e96395a) |
| 01 Photos | Photo category als knoppen; Excel rij 7 schrijft een afhankelijke dropdown voor | Dropdown met "Options depend on Photo purpose" (e96395a) |
| 01, 06, 07, 09-14 | Location-blok in één kolom; de pickers bleven open naast de tekening | Twee kolommen: tekening links, Drawing en Building/Level "From drawing" rechts (57d0e17) |
| 02, 03 | Location-kaart viel ineen tot een smalle kolom (regressie van het nieuwe blok) | Het blok is in de Works-kaart geen eigen container (40b534e) |
| 02, 03 | Technical details vroeg de vijf ontwikkelaarsnotities van de Activity Detail Guide als vragen | De Technical Prompts van Excel: 225 velden, 56 activiteiten; verplicht in UI en server (37680d9) |
| 02, 03 | Tweede discipline (niet in Excel of mockup) | Alleen nog zichtbaar bij een ouder record (50287ce) |
| 02 | Activiteitomschrijving dubbel; ontwikkelaarsnotities als lijst | Eén keer, zonder lijst (40b534e) |
| 03 | Discipline, activiteit, eenheid en ploeg bleven bewerkbaar na "Based on" (kolom I: auto-filled, read-only) | Vergrendeld "From the Works ongoing record" (40b534e) |
| 04 | Geen lege startrij; "Copy previous workday" nam ook aantallen over; afwijkingsmelding zonder bron | Eén lege rij (Excel rij 7), "Copy yesterday" zonder aantallen (Auto-fill rij 71), melding verwijderd (95adb23) |
| 06 | Responsible party was een vaste rollenlijst; geen apart Responsible person | Bedrijvenregister (default van het gerelateerde record), aparte persoon (a8d141d) |
| 06 | Discipline "Discipline / work package" en bewerkbaar | "Discipline", vergrendeld "From the category" (ce78291) |
| 08 | Received by als verplichte keuze in de sign-off (Excel rij 25: alleen auto bar); contractorkaart | Alleen auto bar; optionele Supplier / driver-kaart (b0acddc) |
| 09 | Discipline niet gevuld uit het gekoppelde record | Volgt het werk-/materiaalrecord, read-only (ce78291) |
| 09, 10, 13 | Afhankelijke dropdown verborgen tot de parent gekozen is | Staat er uitgeschakeld met "Filtered by …" (1b24113) |
| 11 | Approval status als veld in de kaart; "Requested by"; contractorhandtekening | Approval status en Prepared by in de auto bar; Originator- en PM-goedkeuringskaart (604e5f9) |
| 11, 13 | Approved by / Reviewed by als leeg read-only veld | Alleen zodra vastgelegd (95adb23) |
| 12 | Discipline uit de gekoppelde inspectie bleef bewerkbaar | Read-only "From the linked record" (40b534e) |
| 13, 14, en de andere "Status · AUTO BAR"-formulieren | Status herhaald in de sign-offkaart | Alleen in de auto bar (842dfbb, 1b24113) |
| 14 | Voorlopig nummer "-HSE-" bij een near miss | "-INC-" (842dfbb) |
| 14 | HSE Incident-tegel opende het observatieconcept | Eigen concept per formulier (7939e9c) |
| 15 | "Meeting number / reference" (geen Excel-rij) | Alleen nog bij een ouder record (f2c6e6d) |

## Per formulier

Per formulier staan de mockup, de captures, de vergeleken toestanden en het aantal open punten. Open punten staan als **Open** in het [bewijsregister](V5-BEWIJSREGISTER.md) onder hun checklist-ID.

| # | Formulier | Captures | Open | Open punten |
|---|---|---|---:|---|
| 01 | Photos | `01-photos-*` | 0 | — |
| 02 | Works Ongoing | `02-works-ongoing-*` | 0 | — |
| 03 | Works Completed | `03-works-completed-*` | 1 | WC-VIS09: elke inspectiestatus apart als browsercapture |
| 04 | Workforce | `04-workforce-*` | 0 | — |
| 05 | Project Delay Report | `05-project-delay-report-*` | 2 | PDR-H226 / PDR-VIS08: het verplichte "Duration is" (Actual / Estimated) staat niet in mockup 05; Excel F vraagt actual of estimated duidelijk te maken. Besluit nodig |
| 06 | Issue | `06-issues-*` | 2 | O1 (ISS-R010, ISS-VIS03) |
| 07 | HSE | `07-hse-*` | 2 | O1 (HSE-R010, HSE-VIS03) |
| 08 | Materials Delivery | `08-materials-delivery-*` | 1 | O2 (MAT-VIS01) |
| 09 | Inspections | `09-inspections-*`, `09-inspections-started-*` | 0 | — |
| 10 | Technical Instructions | `10-technical-instructions-*` | 2 | O1 (TI-R010, TI-VIS03) |
| 11 | Change Order | `11-change-order-*` | 2 | O1 (CO-R012, CO-VIS03) |
| 12 | NCR | `12-ncr-*` | 2 | O1 (NCR-R011, NCR-VIS03) |
| 13 | Lessons Learned | `13-lessons-learned-*` | 2 | O2 (LL-VIS01); LL-VIS09: Form Log en rapportfilter niet als browsertest |
| 14 | HSE Incident | `14-hse-incident-*` | 4 | O1 (INC-R011, INC-VIS03); O4 (INC-VIS04); INC-VIS09: beperking letselgegevens bij heropenen, log en export niet als browsertest |
| 15 | Agreements Made | `15-agreements-made-*` | 5 | O2 (AGR-VIS01); O3 (AGR-VIS04, AGR-VIS09, AGR-SIGN, AGR-NOTES) |

### Open punten

- **O1 · Exact location als vrije tekst.** Betreft Issue, HSE, TI, CO, NCR en HSE Incident.
  - Mockups en Excel (Location-rij: "Location block: drawing picker + pin → building / level (auto) + detail text"; Form Steps L3: "otherwise user completes text") vragen een vrije tekst "Exact location / grid / level" (FROM PIN).
  - Deze zes formulieren gebruiken de locatieboom van het project ("Exact project location"). Issue, HSE en HSE Incident tonen ook GPS-knoppen die de mockups niet tonen.
  - Works Ongoing / Completed en Photos hebben de vrije tekst wel.
  - Herstel: een veld `exact_location` per formulier (catalogus, serverregel, opslag, rapporten).
- **O2 · Gebouwkeuze boven de titel.** Betreft Materials Delivery, Lessons Learned en Agreements Made.
  - De mockups hebben op deze formulieren geen gebouwkeuze. De app archiveert elk record onder een gebouw.
  - Besluit nodig: het gebouw automatisch zetten, verplaatsen naar een bestaande kaart, of laten staan.
- **O3 · Agreements sign-off.**
  - Mockup 15 toont drie kaarten: Recording supervisor, Contractor en Client representative.
  - De app heeft de oudere tweepartijenhandtekening: contractor en Supervision (consultant).
- **O4 · HSE reviewer.**
  - Het incidentformulier vraagt verplicht een "HSE reviewer". Excel heeft dat veld niet: de afsluiting gebeurt door de HSE Officer in het sign-off log.
  - Het veld stuurt nu wie de melding krijgt. Besluit nodig: weglaten (melding naar alle HSE-managers) of houden.
