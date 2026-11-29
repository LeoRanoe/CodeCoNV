# CODECO v5 mockupvergelijking

Vergelijking van elk formulier met de klantmockup (`mockups/01-…15-….png` uit de ZIP van 25-11-2026). Elk formulier is geopend via zijn eigen Workspace-tegel, zoals een supervisor het opent, en full page vastgelegd door `apps/web/tests/e2e/v5-mockup-captures.spec.ts`:

- **Leeg concept** op 1440×900, 1366×768, 1024×768, 844×390 en 390×844.
- **Ingevuld concept** (elk zichtbaar veld met een geldige waarde, niets ingediend) op 1366×768 en 390×844.
- **Nederlands**, leeg, op 1366×768.
- **Inspections** ook gestart (checklist, Result en Sign-off), op 1366×768 en 390×844.
- **Works Completed** in elke inspectiestatus, de Form Log en het rapportfilter van **Lessons Learned**, en een **HSE Incident** heropend door HSE-management en door een lezer zonder letselrecht, op 1366×768 (`v5-state-proofs.spec.ts`).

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
| 05, 06, 07, 10, 11, 12, 14 | Geen vrije tekst "Exact location / grid / level" (FROM PIN) in de Location-kaart; Issue / HSE / Incident toonden een GPS-kaart | Tekstveld na het tekeningblok, verplicht en door de server gecontroleerd; GPS-kaart weg uit het formulier (D-48, b707a3a) |
| 08, 13, 15 | Gebouwkeuze boven de titel | Niet meer gevraagd; nieuw record onder het hele project (D-49, b707a3a) |
| 15 | Tweepartijenhandtekening (contractor, consultant) | Drie kaarten: Recording supervisor, Contractor, Client representative (D-50, b707a3a) |
| 05, 06, 07, 10, 12, 15 | "Not on site? Send to … app" ontbrak | Vinkje onder de partijkaart; de partij tekent in het eigen portaal, als bevestiging in het sign-off log (D-53, 202611270014) |
| 14 | Verplichte "HSE reviewer" | Niet meer gevraagd (Word v2.0: geen reviewer) (D-51, b707a3a) |
| 05 | "Duration is" zonder voorkeuze | Blijft (Excel F), start als Estimated (D-52, b707a3a) |
| 02, 03 (NL) | Technical Prompts in een Nederlandse sessie in het Engels | Nederlandse labels, opties, notities en hints (D-54, b707a3a) |

## Per formulier

Per formulier staan de mockup, de captures, de vergeleken toestanden en het aantal open punten. Open punten staan als **Open** in het [bewijsregister](V5-BEWIJSREGISTER.md) onder hun checklist-ID.

| # | Formulier | Captures | Open | Open punten |
|---|---|---|---:|---|
| 01 | Photos | `01-photos-*` | 0 | — |
| 02 | Works Ongoing | `02-works-ongoing-*` | 0 | — |
| 03 | Works Completed | `03-works-completed-*` | 0 | — |
| 04 | Workforce | `04-workforce-*` | 0 | — |
| 05 | Project Delay Report | `05-project-delay-report-*` | 0 | — |
| 06 | Issue | `06-issues-*` | 0 | — |
| 07 | HSE | `07-hse-*` | 0 | — |
| 08 | Materials Delivery | `08-materials-delivery-*` | 0 | — |
| 09 | Inspections | `09-inspections-*`, `09-inspections-started-*` | 0 | — |
| 10 | Technical Instructions | `10-technical-instructions-*` | 0 | — |
| 11 | Change Order | `11-change-order-*` | 0 | — |
| 12 | NCR | `12-ncr-*` | 0 | — |
| 13 | Lessons Learned | `13-lessons-learned-*` | 0 | — |
| 14 | HSE Incident | `14-hse-incident-*` | 0 | — |
| 15 | Agreements Made | `15-agreements-made-*` | 0 | — |

### Besloten in ronde 4 (28-11-2026)

De vier open punten van ronde 3 zijn beslist met de klantdocumentatie als leidraad (de opdrachtgever, 28-11-2026) en gebouwd; zie [V5-DECISION-REGISTER](V5-DECISION-REGISTER.md) D-48 t/m D-54.

- **O1 · Exact location als tekst** (D-48): Issue, HSE, TI, CO, NCR, HSE Incident en ook de Project Delay Report (mockup 05 toont het veld eveneens). De GPS-kaart staat niet meer in het formulier.
- **O2 · Gebouwkeuze** (D-49): niet gevraagd op Materials Delivery, Lessons Learned en Agreements Made; een nieuw record staat onder het hele project.
- **O3 · Agreements sign-off** (D-50): drie kaarten zoals mockup 15, met "Send to app" voor contractor en client (D-53).
- **O4 · HSE reviewer** (D-51): weg; Word v2.0 kent geen reviewer.
- **PDR "Duration is"** (D-52): blijft volgens Excel en start als Estimated.

Per formulier staan **0 open punten**.

## Ronde 5 (28-11-2026): alle formulieren opnieuw naast hun mockup

Na ronde 4 is elk formulier opnieuw vastgelegd en naast zijn mockup gelegd. Gevonden en hersteld (commit `85fde9d`, `769279a`):

| Formulier | Verschil | Herstel |
|---|---|---|
| Alle met locatie (01, 05-07, 09-14) | Exacte locatie als losse rij onder het blok; "Exact project location"; dubbel label "Location" | In de rechterkolom van het Location-blok onder Building / Level; "Level / floor"; geen dubbel label |
| 09 | Gestarte inspectie zonder tekeningblok en zonder exacte locatie; getuige alleen als keuzelijst; geen checklist-werkbalk | Location-blok met exacte locatie (verplicht bij afronden) en pin; kaart "Contractor witness" (getuige-event of Send to app); tellingen, "Set all open to Pass", open / fails / inklappen |
| Alle sign-offs | Kop zonder badge; geen bevestigingszin; contractorkaart met naam + functie en een vinkje | Chip, titel en "On this tablet" / "Sign now"; "I confirm …"; "Signs here, on site", contactpersoon, "Not on site? Send to … app" als link met de eigen toelichting per formulier |
| 06, 07, 10, 11, 12, 02, 03 | "DEFAULT"-velden zonder label en zonder voorinvulling | Default-label en voorinvulling: verantwoordelijke en streefdatum (06), actiehouder en vervaldatum (07), actiehouder (10), tekeningreferentie (09-11), eisreferentie en "Detected during" (12), ploeg (02), hoeveelheid (03) |
| 07 | Risicoklasse als keuze | Berekend kans × ernst, alleen-lezen ("High · 16") |
| 08 | Status niet voorgesteld; opslaglocatie verplicht; "Stored on site"; één uploadknop voor certificaten | Status uit besteld / geleverd; opslag optioneel; certificaat met "Take a picture / Add a file"; Send to supplier app |
| 10, 11, 12, 13, 15, 05 | Categorie als knoppen | Keuzelijst (Excel: Dependent dropdown) |
| 11 | Toegevoegde / vervallen hoeveelheid | Eén Quantity + Unit (rij 12) |
| 14 | Incidentdatum in de auto bar | In kaart 1; auto bar "Reported date/time"; onderzoek Ja bij ernst ≥ 3; acties als tabel |
| 02 | Geen blokkade-schakelaar; discipline en activiteit onder elkaar | "Is work blocked?" (aan bij On Hold); naast elkaar |
| 01 | Discipline naast purpose; "Location detail" | Indeling als mockup; "Exact location / grid / level" in het blok |
| 04, 06, 07, 10, 11, 12 | Bezoekers, "Restrict …", footer "Attachments (n)", NCR-functie en uitlegvak, "Change author", "Upload attachment" | Niet meer op een nieuw formulier (geen klantbron) |

### Verschillen die blijven (verklaard)

- **"FROM PIN":** een tekening met stramien in het documentenregister vult de exacte locatie uit de pin of het gebied ("Grid C/4"), bewerkbaar; zonder stramien zegt het scherm dat en wordt de tekst getypt (D-60, vervangt D-55).
- **Photos, exacte locatie:** verplicht, ook bij de snelle "Take photo" (Excel Photos rij 9; D-59, vervangt D-56).
- **Gestippelde "Shown when …"-kaders** van de mockups: dezelfde velden verschijnen onder dezelfde voorwaarde, zonder apart kader.
- **"Agreed by", personen en getuigen:** de registerkeuze met "Other / not in the list" (vrije namen) in plaats van één meerkeuzelijst.
- De algemene verschillen hierboven (app-shell, geen '± min', ongetekende kaart, fixture zonder uitgegeven tekening).

Per formulier staan na ronde 5 **0 open punten**. Captures: `v5-mockup-captures/` van de gate op `1291b15`; structuurcontrole zonder problemen op alle breedtes en in beide talen.
