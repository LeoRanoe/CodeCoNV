# CODECO v5 formulierchecklist

Deze checklist is de acceptatielijst voor alle 15 klantformulieren. De [opleveraudit](V5-OPLEVERAUDIT-2026-11-27.md) beschrijft 11 concrete afwijkingen en werkpunten op commit `16c28f3`. Deze lijst geeft elke genummerde bronrij een eigen vinkje, inclusief velden met status, metadata, conditionele invoer of een verplaatsing naar een actiedialoog. De [uitvoeringsprompt](V5-AUTONOME-OPLEVERPROMPT.txt) maakt de checklist verplicht. Gebruik de ZIP als bron voor de letterlijke eisen.

## Opleverregel

**De acceptatie voor klantreview vereist nul open, onverklaarde, overgeslagen of onverifieerbare verschillen.** Vink een regel af zodra de actuele applicatie op de uiteindelijke oplevercommit voldoet en het bewijs is vastgelegd. Beoordeel zowel zichtbare verschillen als gedrag. Een legitieme conditionele afwezigheid, een bronconflict dat volgens de afgesproken bronvolgorde is opgelost en een popup die aan de ruimtecriteria hieronder voldoet, krijgen bewijs op hun eigen regel. Een terugval voor ontbrekende projectinput blijft alleen acceptabel als de bron die terugval toestaat en de functie met geldige fixtures is bewezen. Markeer een vereiste zonder bewijs als open en werk zelfstandig door aan de andere rijen.

- [ ] **START-01** · Verifieer het originele ZIP-bestand en de huidige branch. Bron `C:/Users/lrano/Desktop/CODECO_Developer_Package_v5.zip`, SHA-256 `227FFDFAE7857655529F088923CF4807259A6DB1C3A7D96B814F5EFFC9F3B457`. De ZIP is van 25 november 2026.
- [ ] **START-02** · Leg de gebruikte Excel v5.0, Word v2.0, mockuprevisie, testtoestand, route, rol, locale en commit vast. Excel bepaalt veldgedrag, Word bepaalt de applicatieflows en mockups 01–15 bepalen de visuele uitwerking. Gebruik 00 als index. Verwerk specifieke actuele v5-correcties en doorhalingen vóór vergelijking.
- [ ] **START-03** · Neem de 11 auditpunten V5-01 t/m V5-11 op in de werkvolgorde. Herbeoordeel wijzigingen sinds `16c28f3` op dezelfde gebruikersroute. De historie uit [OPUS-TRACE-EXCEL](OPUS-TRACE-EXCEL.md) geeft onderzoekspunten en geldt voor een eerdere revisie.
- [ ] **START-04** · Maak een bewijsregister met één rij per checklist-ID. Leg bron, toestand, verwacht gedrag, waarneming, fix, test of screenshots, resultaat en geteste commit vast. Bewaar alleen lokale synthetische fixturegegevens in het bewijs.
- [ ] **START-05** · Koppel en toets de gedeelde werkbladen `START HERE`, `Auto-fill & Visibility`, `Form Steps & Location`, `Sign-off Workflow`, `Roles & Permissions`, `Form Logs`, `Risk & Severity Scales`, `Shared Dropdown Lists`, `Inspection Checklists`, `Activity Detail Guide`, `Technical Prompts` en `Activity Guide QA Review`. Gebruik de drie CHANGE LOG-bladen voor de geldende versie en omschrijving van wijzigingen.

## Veldcontrole

Elke genummerde rij hieronder bevat het veldnummer uit kolom A en het exacte fysieke rijnummer uit het benoemde werkblad. Lees B–I van die rij in het originele Excel-bestand. De korte referentie geeft de bronwaarde van C, D, G en I. Open E voor exacte keuzeopties, volgorde en lege waarden, en F en H voor details, defaults, validatie en verwijzingen. Test dynamische lijsten met realistische projectfixtures. Gebruik de volledige bron voor samengestelde velden, hulpteksten en de toelichting bij werkbladrijen zonder veldnummer.

- [ ] **VELD-01** · Verifieer voor ieder veld het Engelse bronlabel, de Nederlandse weergave, positie, controltype, keuzewaarden, optievolgorde, gevuld voorbeeld, lege toestand, default, betekenis van de waarde en opgeslagen uitkomst. Vergelijk Engelse mockuptekst in een Engelse sessie.
- [ ] **VELD-02** · Test per conditie de zichtbare en verborgen tak. Controleer het wissen of opnieuw valideren van ongeldige afhankelijke waarden. Verifieer verplichtheid, grenswaarden, exclusiviteit, default en bewerkbaarheid aan de UI en bij de geldige serverovergang. Heropen een concept en een inzending en controleer relevante logs en exports.
- [ ] **VELD-03** · Controleer alle modes uit I. Verborgen gegevens staan waar de bron ze verwacht. Auto bar en systeemstatus komen uit de juiste bronwaarden. Een bewerkbare prefill verdraagt handmatige correctie. Verplaatste velden krijgen bewijs in het juiste actiedialoog en de workflowhistorie.
- [ ] **VELD-04** · Verifieer de ongenummerde regels per formulierblad, waaronder formulierspecifieke opmerkingen, workflowprofielen en gerelateerde tabverwijzingen. Bewijs form codes, sign-off, recordlinks, juiste autorisatie en historie voor de hele flow.
- [ ] **VELD-05** · Toets iedere historische afwijking op de huidige branch. Oude auditregels met een gemeld extra onderdeel vragen een besluit op basis van actuele bron, historische compatibiliteit en daadwerkelijke zichtbaarheid. Neem nieuwe verschillen op onder het passende checklist-ID. De codebewijzen bij V5-01 t/m V5-11 staan in de opleveraudit.

## Visuele meetmethode

Gebruik de normale Workspace-route en een fixture die dezelfde ingevulde toestand als de klantmockup geeft. Zet bij tekening, voorwaarden, handtekening, gekozen tab en status dezelfde toestand. Herhaal met een leeg concept en de voorwaardelijke toestanden die de mockup niet toont. Vergelijk de screenshots naast elkaar, inclusief bovenkant, volledige scrollpagina en onderkant. Gebruik een vergelijkbare inhoudsbreedte. De PNG toont voorbeelddata. Verifieer op tabletlandschap en desktop, waaronder 1366×768 en 1024×768, op 390×844 en 844×390, en met lange labels in beide talen.

- **VIS 01** · Vergelijk linkernavigatie, formulierkop, titel direct onder de auto bar, iconen, labels, status en elke automatisch ingevulde weergave uit het bronvoorbeeld.
- **VIS 02** · Vergelijk exacte sectievolgorde, nummering en titels, kaarten, rijindeling, veldgroepering, proporties, kolommen binnen een kaart en witruimte. Controleer bovenaan én na scrollen.
- **VIS 03** · Vergelijk controltype, letterlijke labels, hulptekst, geselecteerde en onbeschikbare staten, kleur en typografie, tekenkaart en camerabediening waar van toepassing. Hanteer dezelfde inhoud, toestand en schaal bij de visuele vergelijking.
- **VIS 04** · Vergelijk sign-offkaart, rol, acties, footer, resterende verplichte velden, autosave en conceptgedrag. Controleer mobiel, tabletlandschap, lange labels, bereikbaarheid van de laatste actie en bediening met toetsenbord.
- **VIS 05** · Leg per formulier de mockup, het actuele full-page bewijs, details bij dynamische of visueel afwijkende toestanden en een diff-notitie vast. Elke nog zichtbare afwijking krijgt exact element, viewport, toestand, bron en herstelactie. Herhaal na de fix.
- **POP** · Houd de mockuponderdelen inline waar de beschikbare ruimte dat toelaat. Bij een toegestane ruimte-uitzondering of voorgeschreven workflowactie open je dezelfde logische invoer of actie in een passende popup. Leg veldgroep, uitlokker, viewport en reden vast. Test focus heen en terug, keyboard en touch, scroll binnen de popup, bereikbaarheid van de actie, annuleren, behoud van velden en bijlagen, en opslaan en heropenen. Bewijs op groot scherm de gewenste indeling en op klein scherm de uitzondering. Registreer bij geen popup dat beide layouts zijn gecontroleerd.

## Historische en huidige afwijkingen

De eerdere Excel-audit registreerde **128 verschillen, 3 ontbrekende onderdelen en 22 extra onderdelen**. Die bevindingen staan hieronder bij het bronveld of bij de aanvullende controles als **Historie** met de regelnummers uit `OPUS-TRACE-EXCEL.md`. De 11 actuele auditpunten zijn nog steeds de startprioriteit. Het afvinken van ieder bronveld blijft verplicht, ook bij een historisch positief resultaat.

## Voortgang per formulier

| Volgorde | Formulier | Code | Genummerde bronrijen |
|---|---|---|---:|
| 01 | Photos | PH | 12 |
| 02 | Works Ongoing | WO | 28 |
| 03 | Works Completed | WC | 23 |
| 04 | Workforce | WF | 12 |
| 05 | Project Delay Report | PDR | 23 |
| 06 | Issue | ISS | 23 |
| 07 | HSE | HSE | 23 |
| 08 | Materials Delivery | MAT | 25 |
| 09 | Inspections | INS | 23 |
| 10 | Technical Instructions | TI | 22 |
| 11 | Change Order | CO | 24 |
| 12 | NCR | NCR | 27 |
| 13 | Lessons Learned | LL | 20 |
| 14 | HSE Incident Registration | INC | 28 |
| 15 | Agreements Made | AGR | 20 |

## 01 Photos

Mockup `01-photos.png` · Excelblad `Photos` · Auditprioriteit V5-01 en V5-03.

### Visueel en functioneel bewijs

- [ ] **PH-VIS01** · Voer VIS 01 uit voor dit formulier.
- [ ] **PH-VIS02** · Voer VIS 02 uit voor dit formulier.
- [ ] **PH-VIS03** · Voer VIS 03 uit voor dit formulier.
- [ ] **PH-VIS04** · Voer VIS 04 uit voor dit formulier.
- [ ] **PH-VIS05** · Voer VIS 05 uit voor dit formulier.
- [ ] **PH-VIS06** · Voer POP uit voor dit formulier.
- [ ] **PH-VIS07** · Vergelijk Photos, Classification, Location en Sign-off / review workflow in de mockupvolgorde. De primaire actie opent de eigen Photos-registratie vanuit Workspace.
- [ ] **PH-VIS08** · Vergelijk de thumbnails, Take a picture en Add a file, caption, Purpose-knoppen, afhankelijke Category en Related record. Test één foto en meerdere foto’s met afzonderlijke gegevens waar de bron dat vereist.
- [ ] **PH-VIS09** · Vergelijk de auto bar met EXIF-opnametijd, de terugval zonder EXIF, de tekenkaart en de handtekening van de maker. Controleer het opgeslagen PH-nummer en de originele foto.

### Genummerde Excel-rijen

- [ ] **PH-R003** · Veld 1 Record ID. · Excel rij 3, B–I. · C `System-generated` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only`
- [ ] **PH-R004** · Veld 2 Project. · Excel rij 4, B–I. · C `Auto-filled / dropdown` · D `Yes` · G `Always` · I `HIDDEN – auto, stored (record view / list / PDF only)`
- [ ] **PH-R005** · Veld 2.1 Title. · Excel rij 5, B–I. · C `Short text (max 120 characters)` · D `Yes (auto-generated if left empty)` · G `Always` · I `SHOWN – pre-filled, editable` · **Historie** missing · OPUS-regel 91
- [ ] **PH-R006** · Veld 3 Photo purpose. · Excel rij 6, B–I. · C `Click buttons` · D `Yes` · G `Always` · I `SHOWN – user input` · **Historie** differs · OPUS-regel 92
- [ ] **PH-R007** · Veld 4 Photo category. · Excel rij 7, B–I. · C `Dependent dropdown` · D `Yes` · G `After Photo purpose` · I `SHOWN – user input`
- [ ] **PH-R008** · Veld 5 Work discipline. · Excel rij 8, B–I. · C `Dropdown` · D `No` · G `If photo relates to construction work` · I `SHOWN – pre-filled, editable` · **Historie** differs · OPUS-regel 94
- [ ] **PH-R009** · Veld 6 Work location. · Excel rij 9, B–I. · C `Location block: drawing picker + pin → building / level (auto) + detail text` · D `Yes` · G `Always` · I `SHOWN – pre-filled, editable` · **Historie** differs · OPUS-regel 95
- [ ] **PH-R010** · Veld 7 Photo date/time. · Excel rij 10, B–I. · C `Date/time default` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only` · **Historie** differs · OPUS-regel 96
- [ ] **PH-R011** · Veld 8 Photo upload. · Excel rij 11, B–I. · C `File upload / multiple files – two buttons: "📷 Take a picture" (camera) + "📎 Add a file" (file picker)` · D `Yes` · G `Always` · I `SHOWN – user input` · **Historie** differs · OPUS-regel 97
- [ ] **PH-R012** · Veld 9 Caption / observation. · Excel rij 12, B–I. · C `Short text` · D `No` · G `Always` · I `SHOWN – user input`
- [ ] **PH-R013** · Veld 10 Related record. · Excel rij 13, B–I. · C `Linked-record selector` · D `No` · G `When applicable` · I `SHOWN – user input` · **Historie** differs · OPUS-regel 99
- [ ] **PH-R014** · Veld 11 Taken by. · Excel rij 14, B–I. · C `Auto-filled user` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only`

### Workflow en aanvullende bronregels

- [ ] **PH-SIGN** · Verifieer het profiel `PHOTO-LOG-SUPERVISION` uit `Sign-off Workflow` rij 14, inclusief geautoriseerde acties, toegestane partijen, volgorde, sign-off, correctieronde waar toepasselijk en bewaarde historie.
- [ ] **PH-NOTES** · Toets de ongenummerde opmerkingen van `Photos`, de bijbehorende gedeelde werkbladen, de voor dit formulier geldende Word-eisen en het eigen Form Log.
- [ ] **PH-H101** · Historie missing · OPUS-regel 101 · Workflow profile PHOTO-LOG-SUPERVISION · Photos have no sign-off profile, no signature and no versioned correction flow.

## 02 Works Ongoing

Mockup `02-works-ongoing.png` · Excelblad `Works Ongoing` · Auditprioriteit V5-03 en V5-04.

### Visueel en functioneel bewijs

- [ ] **WO-VIS01** · Voer VIS 01 uit voor dit formulier.
- [ ] **WO-VIS02** · Voer VIS 02 uit voor dit formulier.
- [ ] **WO-VIS03** · Voer VIS 03 uit voor dit formulier.
- [ ] **WO-VIS04** · Voer VIS 04 uit voor dit formulier.
- [ ] **WO-VIS05** · Voer VIS 05 uit voor dit formulier.
- [ ] **WO-VIS06** · Voer POP uit voor dit formulier.
- [ ] **WO-VIS07** · Vergelijk Location vóór Work, daarna Progress, Technical details, Blockers & evidence en Sign-off. Bekijk de tekening met een geplaatste pin en overgenomen locatiegegevens.
- [ ] **WO-VIS08** · Kies een Concrete Pouring-voorbeeld en vergelijk de gelijknamige veldgroepen, werkitemknoppen, progress-slider en technische vragen. Test een andere activiteit, Other met verplichte Remarks, nat weer en On Hold.
- [ ] **WO-VIS09** · Controleer vrije wijziging van bewerkbare defaults, werk over middernacht waar van toepassing en uitsluitend Supervision in de sign-off.

### Genummerde Excel-rijen

- [ ] **WO-R003** · Veld 1 Record ID. · Excel rij 3, B–I. · C `System-generated` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only`
- [ ] **WO-R004** · Veld 2 Project. · Excel rij 4, B–I. · C `Auto-filled` · D `Yes` · G `Always` · I `HIDDEN – auto, stored (record view / list / PDF only)`
- [ ] **WO-R005** · Veld 2.1 Title. · Excel rij 5, B–I. · C `Short text (max 120 characters)` · D `Yes (auto-generated if left empty)` · G `Always` · I `SHOWN – pre-filled, editable`
- [ ] **WO-R006** · Veld 3 Report date. · Excel rij 6, B–I. · C `Date default` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only` · **Historie** differs · OPUS-regel 110
- [ ] **WO-R007** · Veld 4 Shift. · Excel rij 7, B–I. · C `Click buttons` · D `No` · G `Always` · I `SHOWN – pre-filled, editable` · **Historie** differs · OPUS-regel 111
- [ ] **WO-R008** · Veld 4.1 Weather. · Excel rij 8, B–I. · C `Click buttons` · D `Yes` · G `Always` · I `SHOWN – pre-filled, editable`
- [ ] **WO-R009** · Veld 4.2 Rainfall. · Excel rij 9, B–I. · C `Number (mm)` · D `No` · G `When Weather = Light rain, Heavy rain or Thunderstorm` · I `SHOWN – user input`
- [ ] **WO-R010** · Veld 4.3 Working time lost due to weather. · Excel rij 10, B–I. · C `Number (hours)` · D `No` · G `When Weather = Light rain, Heavy rain or Thunderstorm` · I `SHOWN – user input`
- [ ] **WO-R011** · Veld 5 Work discipline. · Excel rij 11, B–I. · C `Dropdown` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **WO-R012** · Veld 6 Activity. · Excel rij 12, B–I. · C `Dependent dropdown` · D `Yes` · G `After Work discipline is selected` · I `SHOWN – user input`
- [ ] **WO-R013** · Veld 7 Building / area. · Excel rij 13, B–I. · C `Auto-filled from drawing (dropdown only when no drawing is used)` · D `Yes` · G `Always` · I `SHOWN – auto-filled, read-only` · **Historie** differs · OPUS-regel 117
- [ ] **WO-R014** · Veld 8 Exact location / grid / level. · Excel rij 14, B–I. · C `Short text or location selector` · D `Yes` · G `Always` · I `SHOWN – pre-filled, editable` · **Historie** differs · OPUS-regel 118
- [ ] **WO-R015** · Veld 8.1 Drawing location (PDF + pin). · Excel rij 15, B–I. · C `Drawing picker + pin / area marker` · D `No` · G `Always (optional)` · I `SHOWN – user input`
- [ ] **WO-R016** · Veld 9 What exactly is being worked on? · Excel rij 16, B–I. · C `Click buttons (multi-select, dependent on Activity) incl. "Other"` · D `Yes` · G `After Work discipline and Activity are selected` · I `SHOWN – user input` · **Historie** differs · OPUS-regel 120
- [ ] **WO-R017** · Veld 10 Quantity completed. · Excel rij 17, B–I. · C `Number` · D `Yes where measurable` · G `Always; mark N/A only where the activity cannot reasonably be quantified` · I `SHOWN – user input`
- [ ] **WO-R018** · Veld 11 Unit. · Excel rij 18, B–I. · C `Dropdown` · D `Yes where quantity entered` · G `When Quantity completed is entered` · I `SHOWN – pre-filled, editable` · **Historie** differs · OPUS-regel 122
- [ ] **WO-R019** · Veld 12 Progress status. · Excel rij 19, B–I. · C `Click buttons` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **WO-R020** · Veld 13 Progress percentage. · Excel rij 20, B–I. · C `Number / slider` · D `No` · G `When useful for the activity` · I `SHOWN – user input`
- [ ] **WO-R021** · Veld 14 Crew / contractor. · Excel rij 21, B–I. · C `Linked register dropdown` · D `Yes` · G `Always` · I `SHOWN – pre-filled, editable` · **Historie** differs · OPUS-regel 125
- [ ] **WO-R022** · Veld 15 Start / finish time. · Excel rij 22, B–I. · C `Time fields` · D `No` · G `If relevant to activity` · I `SHOWN – user input`
- [ ] **WO-R023** · Veld 16 Activity-specific technical details. · Excel rij 23, B–I. · C `Conditional fields` · D `No; required fields depend on activity` · G `Show only the fields relevant to the selected activity` · I `SHOWN – user input` · **Historie** differs · OPUS-regel 127
- [ ] **WO-R024** · Veld 17 Inspection / test reference. · Excel rij 24, B–I. · C `Linked record / short text` · D `No` · G `When inspection applies` · I `SHOWN – user input`
- [ ] **WO-R025** · Veld 18 Photos. · Excel rij 25, B–I. · C `Multiple image upload – two buttons: "📷 Take a picture" (camera) + "📎 Add a file" (file picker)` · D `No` · G `Always` · I `SHOWN – user input`
- [ ] **WO-R026** · Veld 19 Blocker / issue. · Excel rij 26, B–I. · C `Conditional dropdown + short text` · D `No` · G `Always (optional); required when Progress status = On Hold` · I `SHOWN – user input` · **Historie** differs · OPUS-regel 130
- [ ] **WO-R027** · Veld 20 Remarks. · Excel rij 27, B–I. · C `Short text` · D `No` · G `Always` · I `SHOWN – user input` · **Historie** differs · OPUS-regel 131
- [ ] **WO-R028** · Veld 21 Reported by. · Excel rij 28, B–I. · C `Auto-filled user` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only`
- [ ] **WO-R033** · Veld 22 Sign-off / review workflow. · Excel rij 33, B–I. · C `Linked workflow panel / repeatable sign-off log` · D `Conditional` · G `When this form is submitted or requires review/acknowledgement` · I `SIGN-OFF SECTION (end of form)`
- [ ] **WO-R034** · Veld 23 Workflow status. · Excel rij 34, B–I. · C `System-generated / read-only` · D `System` · G `When a workflow profile is active` · I `SIGN-OFF SECTION (end of form)`

### Workflow en aanvullende bronregels

- [ ] **WO-SIGN** · Verifieer het profiel `WO-DAILY-SUPERVISION` uit `Sign-off Workflow` rij 15, inclusief geautoriseerde acties, toegestane partijen, volgorde, sign-off, correctieronde waar toepasselijk en bewaarde historie.
- [ ] **WO-NOTES** · Toets de ongenummerde opmerkingen van `Works Ongoing`, de bijbehorende gedeelde werkbladen, de voor dit formulier geldende Word-eisen en het eigen Form Log.
- [ ] **WO-H136** · Historie differs · OPUS-regel 136 · Field order · Excel: 2.1 Title, 3 Report date, 4 Shift, 4.1–4.3 Weather, 5 Discipline, 6 Activity, 7 Building, 8 Exact location, 8.1 Drawing, 9 Work item, 10 Quantity, 11 Unit, 12 Progress status, 13 %, 14 Crew, 15 Times, 16 Details, 17 Inspection ref, 18 Photos, 19 Blocker, 20 Remarks. Ours starts with the Location card (drawing first, as the v5.0 note for 8.1 asks within the Location section), puts Crew before Report date, and Photos after Blocker.
- [ ] **WO-H137** · Historie extra · OPUS-regel 137 · Extra optional second discipline (not in Excel).
- [ ] **WO-H138** · Historie extra · OPUS-regel 138 · Extra toggle shown when finish < start.
- [ ] **WO-H139** · Historie extra · OPUS-regel 139 · Legacy free text, shown only when old records hold text.

## 03 Works Completed

Mockup `03-works-completed.png` · Excelblad `Works Completed` · Auditprioriteit V5-03 en V5-04.

### Visueel en functioneel bewijs

- [ ] **WC-VIS01** · Voer VIS 01 uit voor dit formulier.
- [ ] **WC-VIS02** · Voer VIS 02 uit voor dit formulier.
- [ ] **WC-VIS03** · Voer VIS 03 uit voor dit formulier.
- [ ] **WC-VIS04** · Voer VIS 04 uit voor dit formulier.
- [ ] **WC-VIS05** · Voer VIS 05 uit voor dit formulier.
- [ ] **WC-VIS06** · Voer POP uit voor dit formulier.
- [ ] **WC-VIS07** · Vergelijk Work met Based on Works Ongoing record als eerste invoer in die kaart, daarna Location, Inspection, Evidence en Sign-off.
- [ ] **WC-VIS08** · Kies een geschikt WO-record. Vergelijk de overgenomen gegevens, eigen werkitemknoppen, tekening en het gedrag na een andere bronselectie.
- [ ] **WC-VIS09** · Vergelijk de toestanden Awaiting inspection, accepted, rejected en N/A volgens het blad. Controleer outstanding work, referenties en uitsluitend Supervision in de sign-off.

### Genummerde Excel-rijen

- [ ] **WC-R003** · Veld 1 Record ID. · Excel rij 3, B–I. · C `System-generated` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only`
- [ ] **WC-R004** · Veld 2 Project. · Excel rij 4, B–I. · C `Auto-filled` · D `Yes` · G `Always` · I `HIDDEN – auto, stored (record view / list / PDF only)`
- [ ] **WC-R005** · Veld 2.1 Title. · Excel rij 5, B–I. · C `Short text (max 120 characters)` · D `Yes (auto-generated if left empty)` · G `Always` · I `SHOWN – pre-filled, editable`
- [ ] **WC-R006** · Veld 3 Completion date. · Excel rij 6, B–I. · C `Date default` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only` · **Historie** differs · OPUS-regel 148
- [ ] **WC-R007** · Veld 3.1 Based on Works Ongoing record. · Excel rij 7, B–I. · C `Linked-record selector` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **WC-R008** · Veld 4 Work discipline. · Excel rij 8, B–I. · C `Dropdown` · D `Yes` · G `Always` · I `SHOWN – auto-filled, read-only` · **Historie** differs · OPUS-regel 150
- [ ] **WC-R009** · Veld 5 Activity. · Excel rij 9, B–I. · C `Dependent dropdown` · D `Yes` · G `After Work discipline` · I `SHOWN – auto-filled, read-only` · **Historie** differs · OPUS-regel 151
- [ ] **WC-R010** · Veld 6 Building / area. · Excel rij 10, B–I. · C `Auto-filled from linked record / drawing` · D `Yes` · G `Always` · I `SHOWN – auto-filled, read-only` · **Historie** differs · OPUS-regel 152
- [ ] **WC-R011** · Veld 7 Exact location / grid / level. · Excel rij 11, B–I. · C `Location selector / short text` · D `Yes` · G `Always` · I `SHOWN – pre-filled, editable`
- [ ] **WC-R012** · Veld 7.1 Drawing location (PDF + pin). · Excel rij 12, B–I. · C `Drawing picker + pin / area marker` · D `No` · G `Always (optional)` · I `SHOWN – pre-filled, editable` · **Historie** differs · OPUS-regel 154
- [ ] **WC-R013** · Veld 8 What was completed? · Excel rij 13, B–I. · C `Activity-dependent Click buttons (multi-select) + conditional text` · D `Yes` · G `After Activity` · I `SHOWN – user input`
- [ ] **WC-R014** · Veld 8.1 Activity-specific technical details. · Excel rij 14, B–I. · C `Conditional fields` · D `No; depends on activity` · G `After Activity` · I `SHOWN – user input`
- [ ] **WC-R015** · Veld 9 Quantity completed. · Excel rij 15, B–I. · C `Number` · D `Yes where measurable` · G `Always; allow N/A only where not measurable` · I `SHOWN – pre-filled, editable` · **Historie** differs · OPUS-regel 157
- [ ] **WC-R016** · Veld 10 Unit. · Excel rij 16, B–I. · C `Dropdown` · D `Yes where quantity entered` · G `When Quantity completed is entered` · I `SHOWN – auto-filled, read-only` · **Historie** differs · OPUS-regel 158
- [ ] **WC-R017** · Veld 11 Completion / inspection status. · Excel rij 17, B–I. · C `Click buttons` · D `Yes` · G `Always` · I `SHOWN – pre-filled, editable` · **Historie** differs · OPUS-regel 159
- [ ] **WC-R018** · Veld 12 Inspection reference. · Excel rij 18, B–I. · C `Linked record selector` · D `No` · G `If inspected` · I `SHOWN – user input` · **Historie** differs · OPUS-regel 160
- [ ] **WC-R019** · Veld 13 Contractor / crew. · Excel rij 19, B–I. · C `Linked register dropdown` · D `Yes` · G `Always` · I `SHOWN – auto-filled, read-only` · **Historie** differs · OPUS-regel 161
- [ ] **WC-R020** · Veld 14 Photo evidence. · Excel rij 20, B–I. · C `Multiple image upload – two buttons: "📷 Take a picture" (camera) + "📎 Add a file" (file picker)` · D `Recommended` · G `Always` · I `SHOWN – user input`
- [ ] **WC-R021** · Veld 15 Outstanding work / defects. · Excel rij 21, B–I. · C `Conditional short text + linked record` · D `No` · G `If not accepted or outstanding work exists` · I `SHOWN – user input`
- [ ] **WC-R022** · Veld 16 Remarks. · Excel rij 22, B–I. · C `Short text` · D `No` · G `Always` · I `SHOWN – user input`
- [ ] **WC-R023** · Veld 17 Reported by. · Excel rij 23, B–I. · C `Auto-filled user` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only`
- [ ] **WC-R033** · Veld 18 Sign-off / review workflow. · Excel rij 33, B–I. · C `Linked workflow panel / repeatable sign-off log` · D `Conditional` · G `When this form is submitted or requires review/acknowledgement` · I `SIGN-OFF SECTION (end of form)`
- [ ] **WC-R034** · Veld 19 Workflow status. · Excel rij 34, B–I. · C `System-generated / read-only` · D `System` · G `When a workflow profile is active` · I `SIGN-OFF SECTION (end of form)`

### Workflow en aanvullende bronregels

- [ ] **WC-SIGN** · Verifieer het profiel `WC-COMPLETION-SUPERVISION` uit `Sign-off Workflow` rij 16, inclusief geautoriseerde acties, toegestane partijen, volgorde, sign-off, correctieronde waar toepasselijk en bewaarde historie.
- [ ] **WC-NOTES** · Toets de ongenummerde opmerkingen van `Works Completed`, de bijbehorende gedeelde werkbladen, de voor dit formulier geldende Word-eisen en het eigen Form Log.
- [ ] **WC-H169** · Historie differs · OPUS-regel 169 · Field order · Excel: 3 Completion date, 3.1 Based on, 4 Discipline, 5 Activity, 6–7.1 Location, 8 What was completed, 8.1 Details, 9 Quantity, 10 Unit, 11 Status, 12 Inspection ref, 13 Crew, 14 Photos, 15 Outstanding, 16 Remarks. Ours: Based on before the date, Crew before the location, Location after the quantity.
- [ ] **WC-H170** · Historie extra · OPUS-regel 170 · Extra optional second discipline.
- [ ] **WC-H171** · Historie extra · OPUS-regel 171 · Not in the Excel sheet.
- [ ] **WC-H172** · Historie extra · OPUS-regel 172 · Extra read-only "Inspected by" (written when a reviewer picks Inspected - …).

## 04 Workforce

Mockup `04-workforce.png` · Excelblad `Workforce` · Auditprioriteit V5-02.

### Visueel en functioneel bewijs

- [ ] **WF-VIS01** · Voer VIS 01 uit voor dit formulier.
- [ ] **WF-VIS02** · Voer VIS 02 uit voor dit formulier.
- [ ] **WF-VIS03** · Voer VIS 03 uit voor dit formulier.
- [ ] **WF-VIS04** · Voer VIS 04 uit voor dit formulier.
- [ ] **WF-VIS05** · Voer VIS 05 uit voor dit formulier.
- [ ] **WF-VIS06** · Voer POP uit voor dit formulier.
- [ ] **WF-VIS07** · Vergelijk de Workforce-tabel met Worker discipline, Contractor, Number, rijactie, Add row, totaal en Remarks. Gebruik drie verschillende werkregels zoals in de visual.
- [ ] **WF-VIS08** · Controleer op de nieuwe tabel opslaan, heropenen en telling per gebouw en project. Test ook bestaande bezettingsregels met de bestaande statusgegevens.
- [ ] **WF-VIS09** · Vergelijk de Title, WF-Record ID, Sign-off-kaart en de action bar. Toets bestaande gebouw- of bezoekersbediening aan de bron en het vastgelegde besluit D-39.

### Genummerde Excel-rijen

- [ ] **WF-R003** · Veld 1 Record ID. · Excel rij 3, B–I. · C `System-generated` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only` · **Historie** differs · OPUS-regel 178
- [ ] **WF-R004** · Veld 2 Project. · Excel rij 4, B–I. · C `Auto-filled` · D `Yes` · G `Always` · I `HIDDEN – auto, stored (record view / list / PDF only)`
- [ ] **WF-R005** · Veld 2.1 Title. · Excel rij 5, B–I. · C `Short text (max 120 characters)` · D `Yes (auto-generated if left empty)` · G `Always` · I `SHOWN – auto-filled, read-only` · **Historie** missing · OPUS-regel 180
- [ ] **WF-R006** · Veld 3 Report date. · Excel rij 6, B–I. · C `Date default` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only` · **Historie** differs · OPUS-regel 181
- [ ] **WF-R007** · Veld 4 Contractor. · Excel rij 7, B–I. · C `Dropdown (per row)` · D `Yes` · G `Always` · I `SHOWN – user input` · **Historie** differs · OPUS-regel 182
- [ ] **WF-R008** · Veld 5 Worker discipline. · Excel rij 8, B–I. · C `Dropdown (per row) + "+ Add other discipline"` · D `Yes` · G `Always` · I `SHOWN – user input` · **Historie** differs · OPUS-regel 183
- [ ] **WF-R009** · Veld 8 Number. · Excel rij 9, B–I. · C `Whole number (per row)` · D `Yes` · G `Always` · I `SHOWN – user input` · **Historie** differs · OPUS-regel 184
- [ ] **WF-R010** · Veld 8.1 Total workers on site. · Excel rij 10, B–I. · C `System-calculated (read-only)` · D `System` · G `Always` · I `SHOWN – auto-filled, read-only`
- [ ] **WF-R011** · Veld 14 Remarks. · Excel rij 11, B–I. · C `Short text` · D `No` · G `Always (optional)` · I `SHOWN – user input` · **Historie** differs · OPUS-regel 186
- [ ] **WF-R012** · Veld 15 Submitted by. · Excel rij 12, B–I. · C `Auto-filled user` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only` · **Historie** differs · OPUS-regel 187
- [ ] **WF-R017** · Veld 16 Sign-off / review workflow. · Excel rij 17, B–I. · C `Linked workflow panel / repeatable sign-off log` · D `Conditional` · G `When this form is submitted or requires review/acknowledgement` · I `SIGN-OFF SECTION (end of form)`
- [ ] **WF-R018** · Veld 17 Workflow status. · Excel rij 18, B–I. · C `System-generated / read-only` · D `System` · G `When a workflow profile is active` · I `SIGN-OFF SECTION (end of form)`

### Workflow en aanvullende bronregels

- [ ] **WF-SIGN** · Verifieer het profiel `WF-ATTENDANCE-SUPERVISION` uit `Sign-off Workflow` rij 17, inclusief geautoriseerde acties, toegestane partijen, volgorde, sign-off, correctieronde waar toepasselijk en bewaarde historie.
- [ ] **WF-NOTES** · Toets de ongenummerde opmerkingen van `Workforce`, de bijbehorende gedeelde werkbladen, de voor dit formulier geldende Word-eisen en het eigen Form Log.
- [ ] **WF-H191** · Historie extra · OPUS-regel 191 · Extra optional crew text per row.
- [ ] **WF-H192** · Historie extra · OPUS-regel 192 · Extra visitor registration (not counted).
- [ ] **WF-H193** · Historie extra · OPUS-regel 193 · Extra: one count per building.
- [ ] **WF-H194** · Historie extra · OPUS-regel 194 · Extra deviation check against plan / previous day.
- [ ] **WF-H195** · Historie extra · OPUS-regel 195 · Extra signature field in the form (Excel: signature is in the sign-off).

## 05 Project Delay Report

Mockup `05-project-delay-report.png` · Excelblad `Project Delay Report` · Auditprioriteit V5-03.

### Visueel en functioneel bewijs

- [ ] **PDR-VIS01** · Voer VIS 01 uit voor dit formulier.
- [ ] **PDR-VIS02** · Voer VIS 02 uit voor dit formulier.
- [ ] **PDR-VIS03** · Voer VIS 03 uit voor dit formulier.
- [ ] **PDR-VIS04** · Voer VIS 04 uit voor dit formulier.
- [ ] **PDR-VIS05** · Voer VIS 05 uit voor dit formulier.
- [ ] **PDR-VIS06** · Voer POP uit voor dit formulier.
- [ ] **PDR-VIS07** · Vergelijk Delay, Location, Cause, Impact, Recovery en Sign-off. Controleer het afzonderlijke begin- en registratietijdstip en de plek van Affected activity.
- [ ] **PDR-VIS08** · Vergelijk Cause als knoppen met afhankelijke categorie, duur naast eenheid en de Critical path-keuzes. Controleer de recovery-velden en de twee bewijsacties.
- [ ] **PDR-VIS09** · Toon een gekoppelde activiteit met locatie, een andere oorzaak en de optional-response toestand van de verantwoordelijke partij.

### Genummerde Excel-rijen

- [ ] **PDR-R003** · Veld 1 PDR number. · Excel rij 3, B–I. · C `System-generated` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only`
- [ ] **PDR-R004** · Veld 2 Project. · Excel rij 4, B–I. · C `Auto-filled` · D `Yes` · G `Always` · I `HIDDEN – auto, stored (record view / list / PDF only)`
- [ ] **PDR-R005** · Veld 2.1 Title. · Excel rij 5, B–I. · C `Short text (max 120 characters)` · D `Yes (auto-generated if left empty)` · G `Always` · I `SHOWN – pre-filled, editable`
- [ ] **PDR-R006** · Veld 3 Delay start date/time. · Excel rij 6, B–I. · C `Date/time` · D `Yes` · G `Always` · I `SHOWN – pre-filled, editable` · **Historie** differs · OPUS-regel 204
- [ ] **PDR-R007** · Veld 4 Reported date/time. · Excel rij 7, B–I. · C `Auto-filled date/time` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only`
- [ ] **PDR-R008** · Veld 5 Affected activity. · Excel rij 8, B–I. · C `Dropdown / linked work record` · D `Yes` · G `Always` · I `SHOWN – user input` · **Historie** differs · OPUS-regel 206
- [ ] **PDR-R009** · Veld 6 Location. · Excel rij 9, B–I. · C `Location block: drawing picker + pin → building / level (auto) + detail text` · D `Yes` · G `Always` · I `SHOWN – pre-filled, editable` · **Historie** differs · OPUS-regel 207
- [ ] **PDR-R010** · Veld 7 Delay cause type. · Excel rij 10, B–I. · C `Click buttons` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **PDR-R011** · Veld 8 Delay cause category. · Excel rij 11, B–I. · C `Dependent dropdown` · D `Yes` · G `After Delay cause type` · I `SHOWN – user input`
- [ ] **PDR-R012** · Veld 9 Detailed cause. · Excel rij 12, B–I. · C `Short text` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **PDR-R013** · Veld 10 Responsible party. · Excel rij 13, B–I. · C `Dropdown (Project Company Register)` · D `No` · G `Always` · I `SHOWN – user input`
- [ ] **PDR-R014** · Veld 11 Delay duration. · Excel rij 14, B–I. · C `Number` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **PDR-R015** · Veld 12 Duration unit. · Excel rij 15, B–I. · C `Click buttons` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **PDR-R016** · Veld 13 Critical path impact. · Excel rij 16, B–I. · C `Click buttons` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **PDR-R017** · Veld 14 Schedule / milestone impact. · Excel rij 17, B–I. · C `Short text + linked milestone` · D `No` · G `If impact exists` · I `SHOWN – user input` · **Historie** differs · OPUS-regel 215
- [ ] **PDR-R018** · Veld 15 Mitigation / recovery action. · Excel rij 18, B–I. · C `Short text` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **PDR-R019** · Veld 16 Action owner. · Excel rij 19, B–I. · C `User / contractor dropdown` · D `Yes` · G `Always` · I `SHOWN – pre-filled, editable` · **Historie** differs · OPUS-regel 217
- [ ] **PDR-R020** · Veld 17 Target recovery date. · Excel rij 20, B–I. · C `Date` · D `No` · G `If recovery action is required` · I `SHOWN – user input`
- [ ] **PDR-R021** · Veld 18 Evidence. · Excel rij 21, B–I. · C `File upload – two buttons: "📷 Take a picture" (camera) + "📎 Add a file" (file picker)` · D `No` · G `Always` · I `SHOWN – user input`
- [ ] **PDR-R022** · Veld 18.1 Reported by. · Excel rij 22, B–I. · C `Auto-filled user` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only`
- [ ] **PDR-R023** · Veld 19 Status. · Excel rij 23, B–I. · C `Read-only status (set by workflow actions)` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only` · **Historie** differs · OPUS-regel 221
- [ ] **PDR-R028** · Veld 20 Sign-off / review workflow. · Excel rij 28, B–I. · C `Linked workflow panel / repeatable sign-off log` · D `Conditional` · G `When this form is submitted or requires review/acknowledgement` · I `SIGN-OFF SECTION (end of form)`
- [ ] **PDR-R029** · Veld 21 Workflow status. · Excel rij 29, B–I. · C `System-generated / read-only` · D `System` · G `When a workflow profile is active` · I `SIGN-OFF SECTION (end of form)`

### Workflow en aanvullende bronregels

- [ ] **PDR-SIGN** · Verifieer het profiel `PDR-REVIEW-SUPERVISION` uit `Sign-off Workflow` rij 18, inclusief geautoriseerde acties, toegestane partijen, volgorde, sign-off, correctieronde waar toepasselijk en bewaarde historie.
- [ ] **PDR-NOTES** · Toets de ongenummerde opmerkingen van `Project Delay Report`, de bijbehorende gedeelde werkbladen, de voor dit formulier geldende Word-eisen en het eigen Form Log.
- [ ] **PDR-H224** · Historie differs · OPUS-regel 224 · Excel rij 31 · Workflow profile PDR-REVIEW-SUPERVISION · Stage 3 offers "verify"; sheetWorkflow line names the party "Contractor reacts" while Excel says "Responsible party may respond separately".
- [ ] **PDR-H225** · Historie differs · OPUS-regel 225 · Field order · Excel: … 8 Cause category, 9 Detailed cause, 10 Responsible party … Ours swaps Detailed cause and Responsible party. Otherwise in order.
- [ ] **PDR-H226** · Historie extra · OPUS-regel 226 · Extra required "Duration is" Actual / Estimated.
- [ ] **PDR-H227** · Historie extra · OPUS-regel 227 · Extra "Closure note and reviewer" in the form (Excel has no closure note for PDR).

## 06 Issue

Mockup `06-issues.png` · Excelblad `Issue` · Auditprioriteit V5-03.

### Visueel en functioneel bewijs

- [ ] **ISS-VIS01** · Voer VIS 01 uit voor dit formulier.
- [ ] **ISS-VIS02** · Voer VIS 02 uit voor dit formulier.
- [ ] **ISS-VIS03** · Voer VIS 03 uit voor dit formulier.
- [ ] **ISS-VIS04** · Voer VIS 04 uit voor dit formulier.
- [ ] **ISS-VIS05** · Voer VIS 05 uit voor dit formulier.
- [ ] **ISS-VIS06** · Voer POP uit voor dit formulier.
- [ ] **ISS-VIS07** · Vergelijk Issue, Location, Priority, impact & follow-up en Sign-off. Open de ingevulde toestand uit de mockup met Quality en een categorie die Discipline afleidt.
- [ ] **ISS-VIS08** · Vergelijk de prioriteitsknoppen, meervoudige impactkeuze, deadline, actiehouder, gekoppeld record en bijlagen. Controleer condities met een andere categorie.
- [ ] **ISS-VIS09** · Vergelijk beide sign-offkaarten waar toepasselijk. Open Verify en Return vanaf het bronrecord en controleer de vereiste reden, opvolging en terugkeer naar hetzelfde record.

### Genummerde Excel-rijen

- [ ] **ISS-R003** · Veld 1 Issue ID. · Excel rij 3, B–I. · C `System-generated` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only`
- [ ] **ISS-R004** · Veld 2 Project. · Excel rij 4, B–I. · C `Auto-filled` · D `Yes` · G `Always` · I `HIDDEN – auto, stored (record view / list / PDF only)`
- [ ] **ISS-R005** · Veld 2.1 Title. · Excel rij 5, B–I. · C `Short text` · D `Yes` · G `Always` · I `SHOWN – pre-filled, editable`
- [ ] **ISS-R006** · Veld 3 Date/time identified. · Excel rij 6, B–I. · C `Date/time default` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only` · **Historie** differs · OPUS-regel 236
- [ ] **ISS-R007** · Veld 4 Issue type. · Excel rij 7, B–I. · C `Click buttons` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **ISS-R008** · Veld 5 Category. · Excel rij 8, B–I. · C `Dependent dropdown` · D `Yes` · G `After Issue type` · I `SHOWN – user input`
- [ ] **ISS-R009** · Veld 7 Description. · Excel rij 9, B–I. · C `Long text` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **ISS-R010** · Veld 8 Location. · Excel rij 10, B–I. · C `Location block: drawing picker + pin → building / level (auto) + detail text` · D `Yes` · G `Always` · I `SHOWN – pre-filled, editable` · **Historie** differs · OPUS-regel 240
- [ ] **ISS-R011** · Veld 9 Discipline. · Excel rij 11, B–I. · C `Auto-filled (read-only); dropdown only when Category has no fixed discipline` · D `No` · G `After Category; editable only when Category has no fixed discipline` · I `SHOWN – auto-filled, read-only` · **Historie** differs · OPUS-regel 241
- [ ] **ISS-R012** · Veld 10 Priority. · Excel rij 12, B–I. · C `Click buttons` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **ISS-R013** · Veld 11 Impact type. · Excel rij 13, B–I. · C `Click buttons (multi-select)` · D `No` · G `Always` · I `SHOWN – user input`
- [ ] **ISS-R014** · Veld 12 Immediate action taken. · Excel rij 14, B–I. · C `Short text` · D `No` · G `If action taken` · I `SHOWN – user input`
- [ ] **ISS-R015** · Veld 13 Responsible party. · Excel rij 15, B–I. · C `Dropdown (project company list)` · D `Yes` · G `Always` · I `SHOWN – pre-filled, editable` · **Historie** differs · OPUS-regel 245
- [ ] **ISS-R016** · Veld 13.1 Responsible person. · Excel rij 16, B–I. · C `Short text` · D `No` · G `After Responsible party` · I `SHOWN – user input` · **Historie** differs · OPUS-regel 246
- [ ] **ISS-R017** · Veld 14 Corrective action required. · Excel rij 17, B–I. · C `Long text` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **ISS-R018** · Veld 15 Target completion date. · Excel rij 18, B–I. · C `Date` · D `Yes` · G `Always` · I `SHOWN – pre-filled, editable`
- [ ] **ISS-R019** · Veld 16 Related record. · Excel rij 19, B–I. · C `Linked-record selector` · D `No` · G `If applicable` · I `SHOWN – user input`
- [ ] **ISS-R020** · Veld 17 Attachments. · Excel rij 20, B–I. · C `File upload – two buttons: "📷 Take a picture" (camera) + "📎 Add a file" (file picker)` · D `No` · G `Always` · I `SHOWN – user input`
- [ ] **ISS-R021** · Veld 18 Status. · Excel rij 21, B–I. · C `Read-only status (set by workflow actions)` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only` · **Historie** differs · OPUS-regel 251
- [ ] **ISS-R022** · Veld 19 Resolution / closure note – MOVED to action dialog. · Excel rij 22, B–I. · C `Long text` · D `Conditional` · G `When status = Closed` · I `NOT IN FORM – entered in Close / Approve action`
- [ ] **ISS-R023** · Veld 20 Reported by. · Excel rij 23, B–I. · C `Auto-filled user` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only`
- [ ] **ISS-R028** · Veld 21 Sign-off / review workflow. · Excel rij 28, B–I. · C `Linked workflow panel / repeatable sign-off log` · D `Conditional` · G `When this form is submitted or requires review/acknowledgement` · I `SIGN-OFF SECTION (end of form)`
- [ ] **ISS-R029** · Veld 22 Workflow status. · Excel rij 29, B–I. · C `System-generated / read-only` · D `System` · G `When a workflow profile is active` · I `SIGN-OFF SECTION (end of form)`

### Workflow en aanvullende bronregels

- [ ] **ISS-SIGN** · Verifieer het profiel `ISSUE-CLOSEOUT-SUPERVISION` uit `Sign-off Workflow` rij 19, inclusief geautoriseerde acties, toegestane partijen, volgorde, sign-off, correctieronde waar toepasselijk en bewaarde historie.
- [ ] **ISS-NOTES** · Toets de ongenummerde opmerkingen van `Issue`, de bijbehorende gedeelde werkbladen, de voor dit formulier geldende Word-eisen en het eigen Form Log.
- [ ] **ISS-H256** · Historie differs · OPUS-regel 256 · Excel rij 31 · Workflow profile ISSUE-CLOSEOUT-SUPERVISION · Stage 4 "Contractor resubmits" with action "resubmit" for the Contractor; Sign-off sheet R5: Contractor may only Acknowledge, Respond, Upload evidence; the loop is "Supervision returns → response → close".
- [ ] **ISS-H257** · Historie differs · OPUS-regel 257 · Field order · Excel order: 3 Date/time, 4 Issue type, 5 Category, 7 Description, 8 Location, 9 Discipline, 10 Priority, 11 Impact, 12 Immediate action, 13 Responsible party, 14 Corrective action, 15 Target date, 16 Related record, 17 Attachments, 18 Status. Ours moves Discipline before Description, Date/time after Description, and Target date / Related record before Corrective action.

## 07 HSE

Mockup `07-hse.png` · Excelblad `HSE` · Auditprioriteit V5-03.

### Visueel en functioneel bewijs

- [ ] **HSE-VIS01** · Voer VIS 01 uit voor dit formulier.
- [ ] **HSE-VIS02** · Voer VIS 02 uit voor dit formulier.
- [ ] **HSE-VIS03** · Voer VIS 03 uit voor dit formulier.
- [ ] **HSE-VIS04** · Voer VIS 04 uit voor dit formulier.
- [ ] **HSE-VIS05** · Voer VIS 05 uit voor dit formulier.
- [ ] **HSE-VIS06** · Voer POP uit voor dit formulier.
- [ ] **HSE-VIS07** · Vergelijk Observation, Location, Risk, Action en Sign-off. Gebruik een toestand met ingevulde risico- en actiefelden, zoals in de PNG.
- [ ] **HSE-VIS08** · Vergelijk Potential consequence, likelihood, severity en de afgeleide risicorating. Test de geldige matrix en de bronfallback. Bewijs de bewerkbare voorgestelde actiedeadline.
- [ ] **HSE-VIS09** · Vergelijk de bestemde actiehouder, twee bewijsacties, gekoppeld incident en relevante onderteken- en bevestigingskaarten.

### Genummerde Excel-rijen

- [ ] **HSE-R003** · Veld 1 HSE report ID. · Excel rij 3, B–I. · C `System-generated` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only`
- [ ] **HSE-R004** · Veld 2 Project. · Excel rij 4, B–I. · C `Auto-filled` · D `Yes` · G `Always` · I `HIDDEN – auto, stored (record view / list / PDF only)`
- [ ] **HSE-R005** · Veld 2.1 Title. · Excel rij 5, B–I. · C `Short text` · D `Yes` · G `Always` · I `SHOWN – pre-filled, editable`
- [ ] **HSE-R006** · Veld 3 Date/time observed. · Excel rij 6, B–I. · C `Date/time default` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only` · **Historie** differs · OPUS-regel 266
- [ ] **HSE-R007** · Veld 4 Issue type. · Excel rij 7, B–I. · C `Click buttons` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **HSE-R008** · Veld 5 Category. · Excel rij 8, B–I. · C `Dependent dropdown` · D `Yes` · G `After Issue type` · I `SHOWN – user input`
- [ ] **HSE-R009** · Veld 7 Observation / hazard description. · Excel rij 9, B–I. · C `Long text` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **HSE-R010** · Veld 8 Location. · Excel rij 10, B–I. · C `Location block: drawing picker + pin → building / level (auto) + detail text` · D `Yes` · G `Always` · I `SHOWN – pre-filled, editable` · **Historie** differs · OPUS-regel 270
- [ ] **HSE-R011** · Veld 9 Person / contractor involved. · Excel rij 11, B–I. · C `Linked register dropdown` · D `No` · G `If applicable` · I `SHOWN – user input`
- [ ] **HSE-R012** · Veld 10 Potential consequence. · Excel rij 12, B–I. · C `Click buttons (multi-select)` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **HSE-R013** · Veld 11 Risk likelihood. · Excel rij 13, B–I. · C `Click buttons` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **HSE-R014** · Veld 12 Potential severity. · Excel rij 14, B–I. · C `Click buttons` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **HSE-R015** · Veld 13 Risk rating. · Excel rij 15, B–I. · C `System-calculated (read-only)` · D `Yes` · G `After likelihood and severity` · I `SHOWN – auto-filled, read-only` · **Historie** differs · OPUS-regel 275
- [ ] **HSE-R016** · Veld 14 Immediate action taken. · Excel rij 16, B–I. · C `Long text` · D `No` · G `If action taken` · I `SHOWN – user input`
- [ ] **HSE-R017** · Veld 15 Corrective / preventive action. · Excel rij 17, B–I. · C `Long text` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **HSE-R018** · Veld 16 Action owner. · Excel rij 18, B–I. · C `User / contractor dropdown` · D `Yes` · G `Always` · I `SHOWN – pre-filled, editable` · **Historie** differs · OPUS-regel 278
- [ ] **HSE-R019** · Veld 17 Due date. · Excel rij 19, B–I. · C `Date` · D `Yes` · G `Always` · I `SHOWN – pre-filled, editable`
- [ ] **HSE-R020** · Veld 18 Photo evidence. · Excel rij 20, B–I. · C `Multiple image upload – two buttons: "📷 Take a picture" (camera) + "📎 Add a file" (file picker)` · D `Recommended` · G `Always` · I `SHOWN – user input`
- [ ] **HSE-R021** · Veld 19 Related incident. · Excel rij 21, B–I. · C `Linked record` · D `No` · G `If applicable` · I `SHOWN – user input`
- [ ] **HSE-R022** · Veld 20 Status. · Excel rij 22, B–I. · C `Read-only status (set by workflow actions)` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only` · **Historie** differs · OPUS-regel 282
- [ ] **HSE-R023** · Veld 21 Reported by. · Excel rij 23, B–I. · C `Auto-filled user` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only`
- [ ] **HSE-R028** · Veld 22 Sign-off / review workflow. · Excel rij 28, B–I. · C `Linked workflow panel / repeatable sign-off log` · D `Conditional` · G `When this form is submitted or requires review/acknowledgement` · I `SIGN-OFF SECTION (end of form)`
- [ ] **HSE-R029** · Veld 23 Workflow status. · Excel rij 29, B–I. · C `System-generated / read-only` · D `System` · G `When a workflow profile is active` · I `SIGN-OFF SECTION (end of form)`

### Workflow en aanvullende bronregels

- [ ] **HSE-SIGN** · Verifieer het profiel `HSE-OBSERVATION-SUPERVISION` uit `Sign-off Workflow` rij 20, inclusief geautoriseerde acties, toegestane partijen, volgorde, sign-off, correctieronde waar toepasselijk en bewaarde historie.
- [ ] **HSE-NOTES** · Toets de ongenummerde opmerkingen van `HSE`, de bijbehorende gedeelde werkbladen, de voor dit formulier geldende Word-eisen en het eigen Form Log.
- [ ] **HSE-H286** · Historie differs · OPUS-regel 286 · Excel rij 31 · Workflow profile HSE-OBSERVATION-SUPERVISION · Stage 4 "Contractor resubmits" (contractor uses resubmit) — not allowed for contractors per Sign-off sheet R5.
- [ ] **HSE-H287** · Historie differs · OPUS-regel 287 · Field order · Excel: 3 Date, 4 Type, 5 Category, 7 Description, 8 Location, 9 Person involved … Ours puts Person involved before Description and Date after Description.
- [ ] **HSE-H288** · Historie extra · OPUS-regel 288 · Extra "Verification / closure note" in the form (Excel HSE has no closure-note row; closing is a sign-off action).

## 08 Materials Delivery

Mockup `08-materials-delivery.png` · Excelblad `Materials Delivery` · Auditprioriteit V5-05 en V5-10.

### Visueel en functioneel bewijs

- [ ] **MAT-VIS01** · Voer VIS 01 uit voor dit formulier.
- [ ] **MAT-VIS02** · Voer VIS 02 uit voor dit formulier.
- [ ] **MAT-VIS03** · Voer VIS 03 uit voor dit formulier.
- [ ] **MAT-VIS04** · Voer VIS 04 uit voor dit formulier.
- [ ] **MAT-VIS05** · Voer VIS 05 uit voor dit formulier.
- [ ] **MAT-VIS06** · Voer POP uit voor dit formulier.
- [ ] **MAT-VIS07** · Vergelijk Delivery, Quantity, Inspection on arrival en Sign-off. Gebruik dezelfde toestand met gekoppelde PO en Ready-mix concrete. Vergelijk het afzonderlijke certificaatveld.
- [ ] **MAT-VIS08** · Vergelijk de automatische PO-waarden en de vrije PO-invoer, de concrete delivery-ticketkaart, hoeveelheden, eenheid en de keuzes bij levering en ontvangst.
- [ ] **MAT-VIS09** · Vergelijk Accepted en een discrepantie- of andere gevraagde toestand. Test de toepasselijke conformiteitscontrole en de optionele leveranciersbevestiging volgens Sign-off Workflow.

### Genummerde Excel-rijen

- [ ] **MAT-R003** · Veld 1 Delivery record ID. · Excel rij 3, B–I. · C `System-generated` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only`
- [ ] **MAT-R004** · Veld 2 Project. · Excel rij 4, B–I. · C `Auto-filled` · D `Yes` · G `Always` · I `HIDDEN – auto, stored (record view / list / PDF only)`
- [ ] **MAT-R005** · Veld 2.1 Title. · Excel rij 5, B–I. · C `Short text (max 120 characters)` · D `Yes (auto-generated if left empty)` · G `Always` · I `SHOWN – pre-filled, editable`
- [ ] **MAT-R006** · Veld 3 Delivery date/time. · Excel rij 6, B–I. · C `Date/time` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only` · **Historie** differs · OPUS-regel 297
- [ ] **MAT-R007** · Veld 4 Supplier. · Excel rij 7, B–I. · C `Linked register dropdown` · D `Yes` · G `Always` · I `SHOWN – auto-filled, read-only` · **Historie** differs · OPUS-regel 298
- [ ] **MAT-R008** · Veld 5 Purchase order / requisition. · Excel rij 8, B–I. · C `Linked record / short text` · D `Yes` · G `Always` · I `SHOWN – user input` · **Historie** differs · OPUS-regel 299
- [ ] **MAT-R009** · Veld 6 Delivery note number. · Excel rij 9, B–I. · C `Short text` · D `No` · G `If provided` · I `SHOWN – user input`
- [ ] **MAT-R010** · Veld 7 Material group. · Excel rij 10, B–I. · C `Dropdown` · D `Yes` · G `Always` · I `SHOWN – auto-filled, read-only` · **Historie** differs · OPUS-regel 301
- [ ] **MAT-R011** · Veld 8 Material category. · Excel rij 11, B–I. · C `Dependent dropdown` · D `Yes` · G `After Material group` · I `SHOWN – auto-filled, read-only` · **Historie** differs · OPUS-regel 302
- [ ] **MAT-R012** · Veld 9 Material description / specification. · Excel rij 12, B–I. · C `Short text` · D `Yes` · G `Always` · I `SHOWN – auto-filled, read-only` · **Historie** differs · OPUS-regel 303
- [ ] **MAT-R013** · Veld 9.1 Batch / lot / heat number. · Excel rij 13, B–I. · C `Short text` · D `Conditional` · G `When Material group requires traceability` · I `SHOWN – user input`
- [ ] **MAT-R014** · Veld 9.2 Certificate / test certificate. · Excel rij 14, B–I. · C `File upload / linked document – two buttons: "📷 Take a picture" (camera) + "📎 Add a file" (file picker)` · D `Conditional` · G `When Material group requires traceability` · I `SHOWN – user input`
- [ ] **MAT-R015** · Veld 9.3 Concrete delivery ticket details. · Excel rij 15, B–I. · C `Field group` · D `Conditional` · G `When Material category = Ready-mix concrete` · I `SHOWN – user input`
- [ ] **MAT-R016** · Veld 10 Ordered quantity. · Excel rij 16, B–I. · C `Number` · D `Yes` · G `Always` · I `SHOWN – auto-filled, read-only` · **Historie** differs · OPUS-regel 307
- [ ] **MAT-R017** · Veld 11 Delivered quantity. · Excel rij 17, B–I. · C `Number` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **MAT-R018** · Veld 12 Unit. · Excel rij 18, B–I. · C `Dropdown` · D `Yes` · G `Always` · I `SHOWN – auto-filled, read-only` · **Historie** differs · OPUS-regel 309
- [ ] **MAT-R019** · Veld 13 Delivery status. · Excel rij 19, B–I. · C `Click buttons (suggested automatically)` · D `Yes` · G `Always` · I `SHOWN – pre-filled, editable` · **Historie** differs · OPUS-regel 310
- [ ] **MAT-R020** · Veld 14 Condition on arrival. · Excel rij 20, B–I. · C `Click buttons` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **MAT-R021** · Veld 15 Inspection result. · Excel rij 21, B–I. · C `Click buttons` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **MAT-R022** · Veld 16 Storage location. · Excel rij 22, B–I. · C `Location dropdown` · D `No` · G `If accepted and stored` · I `SHOWN – pre-filled, editable` · **Historie** differs · OPUS-regel 313
- [ ] **MAT-R023** · Veld 17 Discrepancy type / remarks. · Excel rij 23, B–I. · C `Multi-select dropdown + short text` · D `Conditional` · G `If exception exists` · I `SHOWN – user input` · **Historie** differs · OPUS-regel 314
- [ ] **MAT-R024** · Veld 18 Photos / documents. · Excel rij 24, B–I. · C `File upload – two buttons: "📷 Take a picture" (camera) + "📎 Add a file" (file picker)` · D `No` · G `Always` · I `SHOWN – user input`
- [ ] **MAT-R025** · Veld 19 Received by. · Excel rij 25, B–I. · C `Auto-filled user` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only` · **Historie** differs · OPUS-regel 316
- [ ] **MAT-R030** · Veld 20 Sign-off / review workflow. · Excel rij 30, B–I. · C `Linked workflow panel / repeatable sign-off log` · D `Conditional` · G `When this form is submitted or requires review/acknowledgement` · I `SIGN-OFF SECTION (end of form)`
- [ ] **MAT-R031** · Veld 21 Workflow status. · Excel rij 31, B–I. · C `System-generated / read-only` · D `System` · G `When a workflow profile is active` · I `SIGN-OFF SECTION (end of form)`

### Workflow en aanvullende bronregels

- [ ] **MAT-SIGN** · Verifieer het profiel `MAT-RECEIPT-SUPERVISION` uit `Sign-off Workflow` rij 21, inclusief geautoriseerde acties, toegestane partijen, volgorde, sign-off, correctieronde waar toepasselijk en bewaarde historie.
- [ ] **MAT-NOTES** · Toets de ongenummerde opmerkingen van `Materials Delivery`, de bijbehorende gedeelde werkbladen, de voor dit formulier geldende Word-eisen en het eigen Form Log.
- [ ] **MAT-H319** · Historie differs · OPUS-regel 319 · Excel rij 33 · Workflow profile MAT-RECEIPT-SUPERVISION · Engine matches (final on submit). The sheetWorkflow line shows a "Supplier signs (optional)" step that the Excel profile does not have (supplier/driver acknowledgement is only an attachment).
- [ ] **MAT-H320** · Historie differs · OPUS-regel 320 · Field order · Excel: 3 Date, 4 Supplier, 5 PO (v5.0: "Show directly after the date and pick first"), 6 Delivery note … Ours: PO, Supplier, Delivery note, then Date.
- [ ] **MAT-H321** · Historie extra · OPUS-regel 321 · Extra "Planned delivery date/time" (shown for Scheduled).
- [ ] **MAT-H322** · Historie extra · OPUS-regel 322 · Extra "Revised delivery date" (required for Delayed / Partial Delivery).
- [ ] **MAT-H323** · Historie extra · OPUS-regel 323 · Extra read-only "Inspection decided by".

## 09 Inspections

Mockup `09-inspections.png` · Excelblad `Inspections` · Auditprioriteit V5-03 en V5-06.

### Visueel en functioneel bewijs

- [ ] **INS-VIS01** · Voer VIS 01 uit voor dit formulier.
- [ ] **INS-VIS02** · Voer VIS 02 uit voor dit formulier.
- [ ] **INS-VIS03** · Voer VIS 03 uit voor dit formulier.
- [ ] **INS-VIS04** · Voer VIS 04 uit voor dit formulier.
- [ ] **INS-VIS05** · Voer VIS 05 uit voor dit formulier.
- [ ] **INS-VIS06** · Voer POP uit voor dit formulier.
- [ ] **INS-VIS07** · Vergelijk Inspection, Location, Checklist, Result en Sign-off op één doorlopende formulierpagina. Gebruik gekozen type, categorie, discipline, bronrecord, tekening en checklistversie.
- [ ] **INS-VIS08** · Vergelijk checklistgroepen, Pass / Fail / N/A, opmerkingen bij Fail, voortgang, gevraagde filters en voorbeeldacties. Bewijs behoud van antwoorden na herladen of sluiten van een grotere view.
- [ ] **INS-VIS09** · Vergelijk resultaatkeuzes, voorstel en afwijkende keuze, velden bij afkeur, referentie naar NCR en de optionele contractor witness. Test hervatten en definitief indienen.

### Genummerde Excel-rijen

- [ ] **INS-R003** · Veld 1 Inspection ID. · Excel rij 3, B–I. · C `System-generated` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only`
- [ ] **INS-R004** · Veld 2 Project. · Excel rij 4, B–I. · C `Auto-filled` · D `Yes` · G `Always` · I `HIDDEN – auto, stored (record view / list / PDF only)`
- [ ] **INS-R005** · Veld 2.1 Title. · Excel rij 5, B–I. · C `Short text (max 120 characters)` · D `Yes (auto-generated if left empty)` · G `Always` · I `SHOWN – pre-filled, editable` · **Historie** differs · OPUS-regel 331
- [ ] **INS-R006** · Veld 3 Inspection date/time. · Excel rij 6, B–I. · C `Date/time default` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only`
- [ ] **INS-R007** · Veld 4 Inspection type. · Excel rij 7, B–I. · C `Dropdown` · D `Yes` · G `Always` · I `SHOWN – user input` · **Historie** differs · OPUS-regel 333
- [ ] **INS-R008** · Veld 5 Inspection category. · Excel rij 8, B–I. · C `Dependent dropdown` · D `Yes` · G `After Inspection type` · I `SHOWN – user input` · **Historie** differs · OPUS-regel 334
- [ ] **INS-R009** · Veld 6 Discipline. · Excel rij 9, B–I. · C `Dropdown` · D `Yes` · G `Always` · I `SHOWN – auto-filled, read-only` · **Historie** differs · OPUS-regel 335
- [ ] **INS-R010** · Veld 7 Work activity / material. · Excel rij 10, B–I. · C `Dropdown / linked record` · D `Yes` · G `Always` · I `SHOWN – user input` · **Historie** differs · OPUS-regel 336
- [ ] **INS-R011** · Veld 8 Location. · Excel rij 11, B–I. · C `Location block: drawing picker + pin → building / level (auto) + detail text` · D `Yes` · G `Always` · I `SHOWN – pre-filled, editable` · **Historie** differs · OPUS-regel 337
- [ ] **INS-R012** · Veld 9 Drawing / specification reference. · Excel rij 12, B–I. · C `Short text / linked document` · D `No` · G `If applicable` · I `SHOWN – pre-filled, editable` · **Historie** differs · OPUS-regel 338
- [ ] **INS-R013** · Veld 10 Checklist. · Excel rij 13, B–I. · C `Dropdown (checklist library) → checklist items` · D `Yes` · G `After Inspection type` · I `SHOWN – user input` · **Historie** differs · OPUS-regel 339
- [ ] **INS-R014** · Veld 10.1 Checklist version. · Excel rij 14, B–I. · C `Auto-filled (read-only)` · D `System` · G `After Checklist is selected` · I `SHOWN – auto-filled, read-only`
- [ ] **INS-R015** · Veld 11 Inspection result. · Excel rij 15, B–I. · C `Click buttons` · D `Yes` · G `After checklist completed` · I `SHOWN – pre-filled, editable` · **Historie** differs · OPUS-regel 341
- [ ] **INS-R016** · Veld 12 Findings / observations. · Excel rij 16, B–I. · C `Long text` · D `Conditional` · G `If result is not Accepted (and not Cancelled)` · I `SHOWN – user input`
- [ ] **INS-R017** · Veld 12.1 Finding type. · Excel rij 17, B–I. · C `Multi-select dropdown` · D `Conditional` · G `If result is not Accepted (and not Cancelled)` · I `SHOWN – user input`
- [ ] **INS-R018** · Veld 13 Corrective action required. · Excel rij 18, B–I. · C `Long text` · D `Conditional` · G `If finding requires action` · I `SHOWN – user input` · **Historie** differs · OPUS-regel 344
- [ ] **INS-R019** · Veld 14 Responsible contractor / person. · Excel rij 19, B–I. · C `Linked register dropdown` · D `No` · G `If action required` · I `SHOWN – pre-filled, editable` · **Historie** differs · OPUS-regel 345
- [ ] **INS-R020** · Veld 15 Re-inspection date. · Excel rij 20, B–I. · C `Date` · D `Conditional` · G `Required if result = Re-inspection Required; optional if Rejected` · I `SHOWN – user input`
- [ ] **INS-R021** · Veld 16 NCR reference. · Excel rij 21, B–I. · C `Linked record` · D `No` · G `If formal non-conformance` · I `SHOWN – user input`
- [ ] **INS-R022** · Veld 17 Photo evidence. · Excel rij 22, B–I. · C `Multiple image upload – two buttons: "📷 Take a picture" (camera) + "📎 Add a file" (file picker)` · D `Recommended` · G `Always` · I `SHOWN – user input` · **Historie** differs · OPUS-regel 348
- [ ] **INS-R023** · Veld 18 Inspected by. · Excel rij 23, B–I. · C `Auto-filled user` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only`
- [ ] **INS-R028** · Veld 20 Sign-off / review workflow. · Excel rij 28, B–I. · C `Linked workflow panel / repeatable sign-off log` · D `Conditional` · G `When this form is submitted or requires review/acknowledgement` · I `SIGN-OFF SECTION (end of form)` · **Historie** differs · OPUS-regel 350
- [ ] **INS-R029** · Veld 21 Workflow status. · Excel rij 29, B–I. · C `System-generated / read-only` · D `System` · G `When a workflow profile is active` · I `SIGN-OFF SECTION (end of form)` · **Historie** differs · OPUS-regel 351

### Workflow en aanvullende bronregels

- [ ] **INS-SIGN** · Verifieer het profiel `INSPECTION-WITNESS-SUPERVISION` uit `Sign-off Workflow` rij 22, inclusief geautoriseerde acties, toegestane partijen, volgorde, sign-off, correctieronde waar toepasselijk en bewaarde historie.
- [ ] **INS-NOTES** · Toets de ongenummerde opmerkingen van `Inspections`, de bijbehorende gedeelde werkbladen, de voor dit formulier geldende Word-eisen en het eigen Form Log.
- [ ] **INS-H353** · Historie extra · OPUS-regel 353 · Extra "Contractor witness" person field; Excel models the witness only as a sign-off action (Witness).

## 10 Technical Instructions

Mockup `10-technical-instructions.png` · Excelblad `Technical Instructions` · Auditprioriteit V5-03.

### Visueel en functioneel bewijs

- [ ] **TI-VIS01** · Voer VIS 01 uit voor dit formulier.
- [ ] **TI-VIS02** · Voer VIS 02 uit voor dit formulier.
- [ ] **TI-VIS03** · Voer VIS 03 uit voor dit formulier.
- [ ] **TI-VIS04** · Voer VIS 04 uit voor dit formulier.
- [ ] **TI-VIS05** · Voer VIS 05 uit voor dit formulier.
- [ ] **TI-VIS06** · Voer POP uit voor dit formulier.
- [ ] **TI-VIS07** · Vergelijk Instruction, Location, Reference, Recipient en Sign-off. Controleer de zelfstandige Instruction type-keuze en de koppeling tussen Discipline en Category.
- [ ] **TI-VIS08** · Vergelijk de uit de locatie afgeleide tekeningreferentie, gekoppeld record, bewijsacties, Issued to, Action owner en due date.
- [ ] **TI-VIS09** · Vergelijk de primaire Issue & notify-actie en de kaarten voor uitgifte en ontvangst. Test contractorreactie en verificatie van uitvoering.

### Genummerde Excel-rijen

- [ ] **TI-R003** · Veld 1 Instruction ID. · Excel rij 3, B–I. · C `System-generated` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only`
- [ ] **TI-R004** · Veld 2 Project. · Excel rij 4, B–I. · C `Auto-filled` · D `Yes` · G `Always` · I `HIDDEN – auto, stored (record view / list / PDF only)`
- [ ] **TI-R005** · Veld 2.1 Title. · Excel rij 5, B–I. · C `Short text (max 120 characters)` · D `Yes (auto-generated if left empty)` · G `Always` · I `SHOWN – pre-filled, editable`
- [ ] **TI-R006** · Veld 3 Instruction date. · Excel rij 6, B–I. · C `Date default` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only` · **Historie** differs · OPUS-regel 362
- [ ] **TI-R007** · Veld 4 Instruction type. · Excel rij 7, B–I. · C `Dropdown` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **TI-R008** · Veld 5 Discipline. · Excel rij 8, B–I. · C `Dropdown` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **TI-R009** · Veld 6 Category / subject. · Excel rij 9, B–I. · C `Dependent dropdown` · D `Yes` · G `After Discipline is selected` · I `SHOWN – user input`
- [ ] **TI-R010** · Veld 7 Location / element. · Excel rij 10, B–I. · C `Location block: drawing picker + pin → building / level (auto) + detail text` · D `Yes` · G `Always` · I `SHOWN – pre-filled, editable` · **Historie** differs · OPUS-regel 366
- [ ] **TI-R011** · Veld 8 Drawing / document reference. · Excel rij 11, B–I. · C `Short text / linked document` · D `No` · G `If applicable` · I `SHOWN – pre-filled, editable` · **Historie** differs · OPUS-regel 367
- [ ] **TI-R012** · Veld 9 Instruction description. · Excel rij 12, B–I. · C `Long text` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **TI-R013** · Veld 10 Reason / background. · Excel rij 13, B–I. · C `Click buttons + short text` · D `No` · G `Always` · I `SHOWN – user input`
- [ ] **TI-R014** · Veld 11 Issued to. · Excel rij 14, B–I. · C `Contractor / company dropdown` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **TI-R015** · Veld 12 Action owner. · Excel rij 15, B–I. · C `Dropdown (contacts of the Issued-to company)` · D `Yes` · G `Always` · I `SHOWN – pre-filled, editable` · **Historie** differs · OPUS-regel 371
- [ ] **TI-R016** · Veld 13 Response required by. · Excel rij 16, B–I. · C `Date` · D `No` · G `If response is required` · I `SHOWN – user input`
- [ ] **TI-R017** · Veld 14 Status. · Excel rij 17, B–I. · C `Read-only status (set by workflow actions)` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only` · **Historie** differs · OPUS-regel 373
- [ ] **TI-R018** · Veld 15 Attachments. · Excel rij 18, B–I. · C `File upload – two buttons: "📷 Take a picture" (camera) + "📎 Add a file" (file picker)` · D `No` · G `Always` · I `SHOWN – user input`
- [ ] **TI-R019** · Veld 16 Related record. · Excel rij 19, B–I. · C `Linked record selector` · D `No` · G `If applicable` · I `SHOWN – user input`
- [ ] **TI-R020** · Veld 17 Acknowledged by / date. · Excel rij 20, B–I. · C `Auto-filled from sign-off log (read-only)` · D `Conditional` · G `After the contractor's 'Acknowledge Receipt' event is recorded in the sign-off log` · I `HIDDEN – auto, stored (record view / list / PDF only)`
- [ ] **TI-R021** · Veld 18 Closed / verified by. · Excel rij 21, B–I. · C `Auto-filled from sign-off log (read-only)` · D `No` · G `When completed` · I `HIDDEN – auto, stored (record view / list / PDF only)` · **Historie** differs · OPUS-regel 377
- [ ] **TI-R022** · Veld 18.1 Issued by. · Excel rij 22, B–I. · C `Auto-filled user` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only`
- [ ] **TI-R027** · Veld 19 Sign-off / review workflow. · Excel rij 27, B–I. · C `Linked workflow panel / repeatable sign-off log` · D `Conditional` · G `When this form is submitted or requires review/acknowledgement` · I `SIGN-OFF SECTION (end of form)`
- [ ] **TI-R028** · Veld 20 Workflow status. · Excel rij 28, B–I. · C `System-generated / read-only` · D `System` · G `When a workflow profile is active` · I `SIGN-OFF SECTION (end of form)`

### Workflow en aanvullende bronregels

- [ ] **TI-SIGN** · Verifieer het profiel `TECH-INSTRUCTION-SUPERVISION` uit `Sign-off Workflow` rij 23, inclusief geautoriseerde acties, toegestane partijen, volgorde, sign-off, correctieronde waar toepasselijk en bewaarde historie.
- [ ] **TI-NOTES** · Toets de ongenummerde opmerkingen van `Technical Instructions`, de bijbehorende gedeelde werkbladen, de voor dit formulier geldende Word-eisen en het eigen Form Log.
- [ ] **TI-H382** · Historie differs · OPUS-regel 382 · Field order · Excel: 3 Date, 4 Type, 5 Discipline, 6 Category, 7 Location, 8 Drawing ref, 9 Description, 10 Reason, 11 Issued to, 12 Owner, 13 Response by, 14 Status, 15 Attachments, 16 Related, 17 Acknowledged, 18 Closed. Ours: Reason and Description before Date and Location; Related and Attachments before Issued to.

## 11 Change Order

Mockup `11-change-order.png` · Excelblad `Change Order` · Auditprioriteit V5-03 en V5-07.

### Visueel en functioneel bewijs

- [ ] **CO-VIS01** · Voer VIS 01 uit voor dit formulier.
- [ ] **CO-VIS02** · Voer VIS 02 uit voor dit formulier.
- [ ] **CO-VIS03** · Voer VIS 03 uit voor dit formulier.
- [ ] **CO-VIS04** · Voer VIS 04 uit voor dit formulier.
- [ ] **CO-VIS05** · Voer VIS 05 uit voor dit formulier.
- [ ] **CO-VIS06** · Voer POP uit voor dit formulier.
- [ ] **CO-VIS07** · Vergelijk Change, Location, Impact, Approval en Sign-off. Gebruik een wijziging met categorie, tekening, hoeveelheid, cost impact, currency en time impact.
- [ ] **CO-VIS08** · Vergelijk SRD en USD en de twee toegestane tijdeenheden. Controleer de overgang naar Pending PM Approval en de afgeleide status in de mockupzone.
- [ ] **CO-VIS09** · Vergelijk de Originator- en PM-kaart. Test de bevoegde PM-actie apart en controleer dat de gedeelde clientweergave alleen ter informatie is.

### Genummerde Excel-rijen

- [ ] **CO-R003** · Veld 1 Change Order ID. · Excel rij 3, B–I. · C `System-generated` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only`
- [ ] **CO-R004** · Veld 2 Project. · Excel rij 4, B–I. · C `Auto-filled` · D `Yes` · G `Always` · I `HIDDEN – auto, stored (record view / list / PDF only)`
- [ ] **CO-R005** · Veld 2.1 Change title. · Excel rij 5, B–I. · C `Short text` · D `Yes` · G `Always` · I `SHOWN – pre-filled, editable`
- [ ] **CO-R006** · Veld 3 Request date. · Excel rij 6, B–I. · C `Date default` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only` · **Historie** differs · OPUS-regel 391
- [ ] **CO-R007** · Veld 4 Change type. · Excel rij 7, B–I. · C `Dropdown` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **CO-R008** · Veld 5 Change category. · Excel rij 8, B–I. · C `Dependent dropdown` · D `Yes` · G `After Change type is selected` · I `SHOWN – user input`
- [ ] **CO-R009** · Veld 7 Change description. · Excel rij 9, B–I. · C `Long text` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **CO-R010** · Veld 8 Reason for change. · Excel rij 10, B–I. · C `Dropdown` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **CO-R011** · Veld 9 Originator / requester. · Excel rij 11, B–I. · C `User or company dropdown` · D `Yes` · G `Always` · I `SHOWN – pre-filled, editable` · **Historie** differs · OPUS-regel 396
- [ ] **CO-R012** · Veld 10 Location / work package. · Excel rij 12, B–I. · C `Location block: drawing picker + pin → building / level (auto) + detail text` · D `Yes` · G `Always` · I `SHOWN – pre-filled, editable` · **Historie** differs · OPUS-regel 397
- [ ] **CO-R013** · Veld 11 Drawing / specification reference. · Excel rij 13, B–I. · C `Linked document / short text` · D `No` · G `If applicable` · I `SHOWN – pre-filled, editable` · **Historie** differs · OPUS-regel 398
- [ ] **CO-R014** · Veld 12 Quantity / unit. · Excel rij 14, B–I. · C `Number + unit dropdown` · D `No` · G `If applicable` · I `SHOWN – user input` · **Historie** differs · OPUS-regel 399
- [ ] **CO-R015** · Veld 13 Cost impact. · Excel rij 15, B–I. · C `Currency amount` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **CO-R016** · Veld 13.1 Currency. · Excel rij 16, B–I. · C `Dropdown` · D `Yes` · G `Always` · I `SHOWN – pre-filled, editable` · **Historie** differs · OPUS-regel 401
- [ ] **CO-R017** · Veld 14 Time impact. · Excel rij 17, B–I. · C `Number + unit dropdown` · D `Yes` · G `Always` · I `SHOWN – user input` · **Historie** differs · OPUS-regel 402
- [ ] **CO-R018** · Veld 15 Cost / schedule assessment. · Excel rij 18, B–I. · C `Long text / attachment` · D `No` · G `If impact exists` · I `SHOWN – user input`
- [ ] **CO-R019** · Veld 16 Approval status. · Excel rij 19, B–I. · C `Read-only status (set by the Project Manager approval action)` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only` · **Historie** differs · OPUS-regel 404
- [ ] **CO-R020** · Veld 17 Approved amount / days – MOVED to action dialog. · Excel rij 20, B–I. · C `Numeric fields` · D `Conditional` · G `When approved` · I `NOT IN FORM – entered in Close / Approve action`
- [ ] **CO-R021** · Veld 18 Instruction to proceed. · Excel rij 21, B–I. · C `Click buttons` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **CO-R022** · Veld 19 Related records. · Excel rij 22, B–I. · C `Linked-record selector` · D `No` · G `If applicable` · I `SHOWN – user input`
- [ ] **CO-R023** · Veld 20 Attachments. · Excel rij 23, B–I. · C `File upload – two buttons: "📷 Take a picture" (camera) + "📎 Add a file" (file picker)` · D `No` · G `Always` · I `SHOWN – user input`
- [ ] **CO-R024** · Veld 21 Prepared by. · Excel rij 24, B–I. · C `Auto-filled user` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only`
- [ ] **CO-R031** · Veld 22 Sign-off / review workflow. · Excel rij 31, B–I. · C `Linked workflow panel / repeatable sign-off log` · D `Conditional` · G `When this form is submitted or requires review/acknowledgement` · I `SIGN-OFF SECTION (end of form)`
- [ ] **CO-R032** · Veld 23 Workflow status. · Excel rij 32, B–I. · C `System-generated / read-only` · D `System` · G `When a workflow profile is active` · I `SIGN-OFF SECTION (end of form)` · **Historie** differs · OPUS-regel 411

### Workflow en aanvullende bronregels

- [ ] **CO-SIGN** · Verifieer het profiel `CHANGE-APPROVAL-SUPERVISION` uit `Sign-off Workflow` rij 24, inclusief geautoriseerde acties, toegestane partijen, volgorde, sign-off, correctieronde waar toepasselijk en bewaarde historie.
- [ ] **CO-NOTES** · Toets de ongenummerde opmerkingen van `Change Order`, de bijbehorende gedeelde werkbladen, de voor dit formulier geldende Word-eisen en het eigen Form Log.
- [ ] **CO-H412** · Historie differs · OPUS-regel 412 · Excel rij 34 · Workflow profile CHANGE-APPROVAL-SUPERVISION · Stage numbering 1,3,4 (no stage 2); Excel stage 3 "Instruction to proceed recorded" is not a stage (ITP is a form field). PM cannot approve own submission: stated in rule text.
- [ ] **CO-H413** · Historie differs · OPUS-regel 413 · Field order · Excel: 3 Date, 4 Type, 5 Category, 7 Description, 8 Reason, 9 Originator, 10 Location, 11 Drawing ref, 12 Quantity, 13 Cost, 14 Time, 15 Assessment … Ours puts Date after Originator and Drawing reference after Time.
- [ ] **CO-H414** · Historie extra · OPUS-regel 414 · Extra read-only "Approved by" in the form (Excel R24: approval who/when lives in the sign-off log).
- [ ] **CO-H415** · Historie extra · OPUS-regel 415 · Extra read-only "Approval date" (same remark).

## 12 NCR

Mockup `12-ncr.png` · Excelblad `NCR` · Auditprioriteit V5-03.

### Visueel en functioneel bewijs

- [ ] **NCR-VIS01** · Voer VIS 01 uit voor dit formulier.
- [ ] **NCR-VIS02** · Voer VIS 02 uit voor dit formulier.
- [ ] **NCR-VIS03** · Voer VIS 03 uit voor dit formulier.
- [ ] **NCR-VIS04** · Voer VIS 04 uit voor dit formulier.
- [ ] **NCR-VIS05** · Voer VIS 05 uit voor dit formulier.
- [ ] **NCR-VIS06** · Voer POP uit voor dit formulier.
- [ ] **NCR-VIS07** · Vergelijk Non-conformance, Location, Detection & severity, Corrective action en Sign-off. Controleer het link-first-pad met Inspection en de herleidbare requirement reference.
- [ ] **NCR-VIS08** · Vergelijk de keuzes voor ernst, containment en disposition. Test samenstellingen en exclusiviteit, de conditionele details en het herstel bij wijziging van de keuze.
- [ ] **NCR-VIS09** · Vergelijk Raise & notify, ontvangst, reactie en terugsturen. Verificatie en verifier/tijd verschijnen via de workflowactie op de beoogde plaats.

### Genummerde Excel-rijen

- [ ] **NCR-R003** · Veld 1 NCR number. · Excel rij 3, B–I. · C `System-generated` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only`
- [ ] **NCR-R004** · Veld 2 Project. · Excel rij 4, B–I. · C `Auto-filled` · D `Yes` · G `Always` · I `HIDDEN – auto, stored (record view / list / PDF only)`
- [ ] **NCR-R005** · Veld 2.1 Title. · Excel rij 5, B–I. · C `Short text` · D `Yes` · G `Always` · I `SHOWN – pre-filled, editable`
- [ ] **NCR-R006** · Veld 3 Date raised. · Excel rij 6, B–I. · C `Date/time default` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only` · **Historie** differs · OPUS-regel 424
- [ ] **NCR-R007** · Veld 4 NCR type. · Excel rij 7, B–I. · C `Dropdown` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **NCR-R008** · Veld 5 Category. · Excel rij 8, B–I. · C `Dependent dropdown` · D `Yes` · G `After NCR type` · I `SHOWN – user input`
- [ ] **NCR-R009** · Veld 7 Non-conformance description. · Excel rij 9, B–I. · C `Long text` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **NCR-R010** · Veld 8 Discipline / work package. · Excel rij 10, B–I. · C `Auto-filled (read-only); dropdown only when no source` · D `Yes` · G `Always` · I `SHOWN – auto-filled, read-only` · **Historie** differs · OPUS-regel 428
- [ ] **NCR-R011** · Veld 9 Location / element. · Excel rij 11, B–I. · C `Location block: drawing picker + pin → building / level (auto) + detail text` · D `Yes` · G `Always` · I `SHOWN – pre-filled, editable` · **Historie** differs · OPUS-regel 429
- [ ] **NCR-R012** · Veld 10 Requirement reference. · Excel rij 12, B–I. · C `Short text / linked document` · D `Yes` · G `Always` · I `SHOWN – pre-filled, editable` · **Historie** differs · OPUS-regel 430
- [ ] **NCR-R013** · Veld 11 Detected during. · Excel rij 13, B–I. · C `Click buttons` · D `Yes` · G `Always` · I `SHOWN – pre-filled, editable` · **Historie** differs · OPUS-regel 431
- [ ] **NCR-R014** · Veld 12 Related inspection. · Excel rij 14, B–I. · C `Linked record` · D `No` · G `If applicable` · I `SHOWN – user input` · **Historie** differs · OPUS-regel 432
- [ ] **NCR-R015** · Veld 13 Severity / classification. · Excel rij 15, B–I. · C `Click buttons` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **NCR-R016** · Veld 14 Immediate containment. · Excel rij 16, B–I. · C `Click buttons (multi-select)` · D `Yes` · G `Always, when an NCR is registered` · I `SHOWN – user input`
- [ ] **NCR-R017** · Veld 15 Disposition. · Excel rij 17, B–I. · C `Click buttons` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **NCR-R018** · Veld 16 Root cause category. · Excel rij 18, B–I. · C `Click buttons` · D `No` · G `After investigation` · I `SHOWN – user input`
- [ ] **NCR-R019** · Veld 17 Root cause analysis. · Excel rij 19, B–I. · C `Long text` · D `No` · G `During investigation` · I `SHOWN – user input`
- [ ] **NCR-R020** · Veld 18 Corrective action. · Excel rij 20, B–I. · C `Long text` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **NCR-R021** · Veld 19 Action owner. · Excel rij 21, B–I. · C `User / contractor dropdown` · D `Yes` · G `Always` · I `SHOWN – pre-filled, editable` · **Historie** differs · OPUS-regel 439
- [ ] **NCR-R022** · Veld 20 Target completion date. · Excel rij 22, B–I. · C `Date` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **NCR-R023** · Veld 21 Verification result – MOVED to action dialog. · Excel rij 23, B–I. · C `Dropdown` · D `Conditional` · G `Before closure` · I `NOT IN FORM – entered in Close / Approve action`
- [ ] **NCR-R024** · Veld 22 Verified by / date – MOVED to action dialog. · Excel rij 24, B–I. · C `User + date` · D `Conditional` · G `Before closure` · I `NOT IN FORM – entered in Close / Approve action`
- [ ] **NCR-R025** · Veld 23 Attachments. · Excel rij 25, B–I. · C `File upload – two buttons: "📷 Take a picture" (camera) + "📎 Add a file" (file picker)` · D `No` · G `Always` · I `SHOWN – user input`
- [ ] **NCR-R026** · Veld 24 Status. · Excel rij 26, B–I. · C `Read-only status (set by workflow actions)` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only` · **Historie** differs · OPUS-regel 444
- [ ] **NCR-R027** · Veld 24.1 Raised by. · Excel rij 27, B–I. · C `Auto-filled user` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only`
- [ ] **NCR-R040** · Veld 25 Sign-off / review workflow. · Excel rij 40, B–I. · C `Linked workflow panel / repeatable sign-off log` · D `Conditional` · G `When this form is submitted or requires review/acknowledgement` · I `SIGN-OFF SECTION (end of form)`
- [ ] **NCR-R041** · Veld 26 Workflow status. · Excel rij 41, B–I. · C `System-generated / read-only` · D `System` · G `When a workflow profile is active` · I `SIGN-OFF SECTION (end of form)`

### Workflow en aanvullende bronregels

- [ ] **NCR-SIGN** · Verifieer het profiel `NCR-CORRECTIVE-SUPERVISION` uit `Sign-off Workflow` rij 25, inclusief geautoriseerde acties, toegestane partijen, volgorde, sign-off, correctieronde waar toepasselijk en bewaarde historie.
- [ ] **NCR-NOTES** · Toets de ongenummerde opmerkingen van `NCR`, de bijbehorende gedeelde werkbladen, de voor dit formulier geldende Word-eisen en het eigen Form Log.
- [ ] **NCR-H448** · Historie differs · OPUS-regel 448 · Excel rij 43 · Workflow profile NCR-CORRECTIVE-SUPERVISION · Stage 4 "Contractor revises" uses resubmit by the Contractor — contractors may only acknowledge/respond/upload (Sign-off sheet R5).
- [ ] **NCR-H449** · Historie differs · OPUS-regel 449 · Field order · Excel: 3 Date, 4 Type, 5 Category, 7 Description, 8 Discipline, 9 Location, 10 Requirement ref, 11 Detected during, 12 Related inspection, 13 Severity, 14 Containment, 15 Disposition, 16 Root cause category, 17 Root cause analysis, 18 Corrective action, 19 Owner, 20 Target date. Ours puts Date after Requirement reference and both root-cause rows after the target date.

## 13 Lessons Learned

Mockup `13-lessons-learned.png` · Excelblad `Lessons Learned` · Auditprioriteit V5-11 voor opname in rapporten.

### Visueel en functioneel bewijs

- [ ] **LL-VIS01** · Voer VIS 01 uit voor dit formulier.
- [ ] **LL-VIS02** · Voer VIS 02 uit voor dit formulier.
- [ ] **LL-VIS03** · Voer VIS 03 uit voor dit formulier.
- [ ] **LL-VIS04** · Voer VIS 04 uit voor dit formulier.
- [ ] **LL-VIS05** · Voer VIS 05 uit voor dit formulier.
- [ ] **LL-VIS06** · Voer POP uit voor dit formulier.
- [ ] **LL-VIS07** · Vergelijk Classification, What happened?, Lesson en Sign-off. Controleer fase en afhankelijke categorie, context en beschrijvende velden, impactknoppen en applicability.
- [ ] **LL-VIS08** · Vergelijk de relevante conditionele discipline/actiehouder, bewijsacties en de Auteur-kaart in de ingevulde en lege toepasselijke toestanden.
- [ ] **LL-VIS09** · Controleer finale inzending als auteur, open opvolging waar toepasselijk en de opname in het Form Log en rapportfilter.

### Genummerde Excel-rijen

- [ ] **LL-R003** · Veld 1 Lesson ID. · Excel rij 3, B–I. · C `System-generated` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only`
- [ ] **LL-R004** · Veld 2 Project. · Excel rij 4, B–I. · C `Auto-filled` · D `Yes` · G `Always` · I `HIDDEN – auto, stored (record view / list / PDF only)`
- [ ] **LL-R005** · Veld 2.1 Title. · Excel rij 5, B–I. · C `Short text` · D `Yes` · G `Always` · I `SHOWN – pre-filled, editable`
- [ ] **LL-R006** · Veld 3 Date recorded. · Excel rij 6, B–I. · C `Date default` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only` · **Historie** differs · OPUS-regel 458
- [ ] **LL-R007** · Veld 4 Project phase. · Excel rij 7, B–I. · C `Dropdown` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **LL-R008** · Veld 5 Lesson category. · Excel rij 8, B–I. · C `Dependent dropdown` · D `Yes` · G `After Project phase is selected` · I `SHOWN – user input`
- [ ] **LL-R009** · Veld 7 Situation / context. · Excel rij 9, B–I. · C `Long text` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **LL-R010** · Veld 8 What happened? · Excel rij 10, B–I. · C `Long text` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **LL-R011** · Veld 9 Impact / consequence. · Excel rij 11, B–I. · C `Multi-select + short text` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **LL-R012** · Veld 10 Root cause / contributing factors. · Excel rij 12, B–I. · C `Long text` · D `No` · G `If known` · I `SHOWN – user input`
- [ ] **LL-R013** · Veld 11 Lesson learned. · Excel rij 13, B–I. · C `Long text` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **LL-R014** · Veld 12 Recommendation / preventive action. · Excel rij 14, B–I. · C `Long text` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **LL-R015** · Veld 13 Applicability. · Excel rij 15, B–I. · C `Click buttons` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **LL-R016** · Veld 14 Discipline. · Excel rij 16, B–I. · C `Dropdown` · D `No` · G `If applicable` · I `SHOWN – user input`
- [ ] **LL-R017** · Veld 15 Action owner. · Excel rij 17, B–I. · C `User / department dropdown` · D `No` · G `If action required` · I `SHOWN – user input`
- [ ] **LL-R018** · Veld 16 Attachments. · Excel rij 18, B–I. · C `File upload – two buttons: "📷 Take a picture" (camera) + "📎 Add a file" (file picker)` · D `No` · G `Always` · I `SHOWN – user input`
- [ ] **LL-R019** · Veld 17 Status. · Excel rij 19, B–I. · C `Read-only status (set by workflow action)` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only`
- [ ] **LL-R020** · Veld 18 Recorded by. · Excel rij 20, B–I. · C `Auto-filled user` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only`
- [ ] **LL-R025** · Veld 19 Sign-off / review workflow. · Excel rij 25, B–I. · C `Linked workflow panel / repeatable sign-off log` · D `Conditional` · G `When this form is submitted or requires review/acknowledgement` · I `SIGN-OFF SECTION (end of form)`
- [ ] **LL-R026** · Veld 20 Workflow status. · Excel rij 26, B–I. · C `System-generated / read-only` · D `System` · G `When a workflow profile is active` · I `SIGN-OFF SECTION (end of form)`

### Workflow en aanvullende bronregels

- [ ] **LL-SIGN** · Verifieer het profiel `LESSON-REVIEW-SUPERVISION` uit `Sign-off Workflow` rij 27, inclusief geautoriseerde acties, toegestane partijen, volgorde, sign-off, correctieronde waar toepasselijk en bewaarde historie.
- [ ] **LL-NOTES** · Toets de ongenummerde opmerkingen van `Lessons Learned`, de bijbehorende gedeelde werkbladen, de voor dit formulier geldende Word-eisen en het eigen Form Log.
- [ ] **LL-H476** · Historie differs · OPUS-regel 476 · Field order · Excel: 3 Date, 4 Phase, 5 Category. Ours: Phase, Category, Date. Rest in order.
- [ ] **LL-H477** · Historie extra · OPUS-regel 477 · Extra read-only "Reviewed by" (row "Recorded by / reviewed by"); Excel has no reviewer.

## 14 HSE Incident Registration

Mockup `14-hse-incident.png` · Excelblad `HSE Incident Registration` · Auditprioriteit V5-03 en V5-08.

### Visueel en functioneel bewijs

- [ ] **INC-VIS01** · Voer VIS 01 uit voor dit formulier.
- [ ] **INC-VIS02** · Voer VIS 02 uit voor dit formulier.
- [ ] **INC-VIS03** · Voer VIS 03 uit voor dit formulier.
- [ ] **INC-VIS04** · Voer VIS 04 uit voor dit formulier.
- [ ] **INC-VIS05** · Voer VIS 05 uit voor dit formulier.
- [ ] **INC-VIS06** · Voer POP uit voor dit formulier.
- [ ] **INC-VIS07** · Vergelijk Incident, Location, People & damage, Response & investigation, Actions & evidence en Sign-off. Test telkens een relevante persoon-, milieu- en schadetoestand uit de bron.
- [ ] **INC-VIS08** · Vergelijk de conditionele groepen, de Level 1–5-schaal en het voorgestelde onderzoek, de correctieve rijen met actiehouder en deadline en de bewijsacties.
- [ ] **INC-VIS09** · Vergelijk de weergaven voor een bevoegde Supervision-gebruiker en de toegestane gedeelde weergave. Controleer de beperking van letselgegevens ook bij heropenen, in log en in export.

### Genummerde Excel-rijen

- [ ] **INC-R003** · Veld 1 Incident ID. · Excel rij 3, B–I. · C `System-generated` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only`
- [ ] **INC-R004** · Veld 2 Project. · Excel rij 4, B–I. · C `Auto-filled` · D `Yes` · G `Always` · I `HIDDEN – auto, stored (record view / list / PDF only)`
- [ ] **INC-R005** · Veld 2.1 Incident title. · Excel rij 5, B–I. · C `Short text` · D `Yes` · G `Always` · I `SHOWN – pre-filled, editable`
- [ ] **INC-R006** · Veld 3 Incident date/time. · Excel rij 6, B–I. · C `Date/time` · D `Yes` · G `Always` · I `SHOWN – pre-filled, editable` · **Historie** differs · OPUS-regel 513
- [ ] **INC-R007** · Veld 4 Reported date/time. · Excel rij 7, B–I. · C `Auto-filled date/time` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only`
- [ ] **INC-R008** · Veld 5 Incident type. · Excel rij 8, B–I. · C `Click buttons` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **INC-R009** · Veld 6 Incident category. · Excel rij 9, B–I. · C `Dependent dropdown` · D `Yes` · G `After Incident type` · I `SHOWN – user input`
- [ ] **INC-R010** · Veld 8 Detailed event description. · Excel rij 10, B–I. · C `Long text` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **INC-R011** · Veld 9 Exact location. · Excel rij 11, B–I. · C `Location block: drawing picker + pin → building / level (auto) + detail text` · D `Yes` · G `Always` · I `SHOWN – pre-filled, editable` · **Historie** differs · OPUS-regel 518
- [ ] **INC-R012** · Veld 10 People involved / affected. · Excel rij 12, B–I. · C `Linked user / contractor register` · D `Conditional` · G `If people involved` · I `SHOWN – user input`
- [ ] **INC-R013** · Veld 11 Injury classification. · Excel rij 13, B–I. · C `Click buttons` · D `Conditional` · G `If injury/illness` · I `SHOWN – user input`
- [ ] **INC-R014** · Veld 12 Nature of injury / illness. · Excel rij 14, B–I. · C `Click buttons + short text` · D `Conditional` · G `If injury/illness` · I `SHOWN – user input`
- [ ] **INC-R015** · Veld 13 Body part affected. · Excel rij 15, B–I. · C `Click buttons` · D `Conditional` · G `If injury/illness` · I `SHOWN – user input`
- [ ] **INC-R016** · Veld 14 Environmental impact. · Excel rij 16, B–I. · C `Click buttons` · D `Conditional` · G `If environmental event` · I `SHOWN – user input`
- [ ] **INC-R017** · Veld 15 Property / equipment damage. · Excel rij 17, B–I. · C `Click buttons + short text` · D `Conditional` · G `If damage occurred` · I `SHOWN – user input`
- [ ] **INC-R018** · Veld 16 Immediate response. · Excel rij 18, B–I. · C `Long text` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **INC-R019** · Veld 17 Authorities / client notified. · Excel rij 19, B–I. · C `Click buttons + date/time` · D `No` · G `If notification required` · I `SHOWN – user input` · **Historie** differs · OPUS-regel 526
- [ ] **INC-R020** · Veld 18 Witnesses. · Excel rij 20, B–I. · C `Linked user / contact register` · D `No` · G `If witnesses` · I `SHOWN – user input`
- [ ] **INC-R021** · Veld 19 Potential / actual severity. · Excel rij 21, B–I. · C `Click buttons` · D `Yes` · G `Always` · I `SHOWN – pre-filled, editable` · **Historie** differs · OPUS-regel 528
- [ ] **INC-R022** · Veld 20 Investigation required. · Excel rij 22, B–I. · C `Click buttons` · D `Yes` · G `Always` · I `SHOWN – pre-filled, editable` · **Historie** differs · OPUS-regel 529
- [ ] **INC-R023** · Veld 21 Investigation findings / root cause. · Excel rij 23, B–I. · C `Long text` · D `Conditional` · G `If investigation required` · I `SHOWN – user input`
- [ ] **INC-R024** · Veld 22 Corrective / preventive actions. · Excel rij 24, B–I. · C `Action list` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **INC-R025** · Veld 23 Photo / document evidence. · Excel rij 25, B–I. · C `Multiple file upload – two buttons: "📷 Take a picture" (camera) + "📎 Add a file" (file picker)` · D `No` · G `Always` · I `SHOWN – user input`
- [ ] **INC-R026** · Veld 24 Related HSE observation. · Excel rij 26, B–I. · C `Linked record` · D `No` · G `If applicable` · I `SHOWN – user input`
- [ ] **INC-R027** · Veld 25 Status. · Excel rij 27, B–I. · C `Read-only status (set by workflow actions)` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only` · **Historie** differs · OPUS-regel 534
- [ ] **INC-R028** · Veld 26 Reported by. · Excel rij 28, B–I. · C `Auto-filled user` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only` · **Historie** differs · OPUS-regel 535
- [ ] **INC-R033** · Veld 27 Sign-off / review workflow. · Excel rij 33, B–I. · C `Linked workflow panel / repeatable sign-off log` · D `Conditional` · G `When this form is submitted or requires review/acknowledgement` · I `SIGN-OFF SECTION (end of form)`
- [ ] **INC-R034** · Veld 28 Workflow status. · Excel rij 34, B–I. · C `System-generated / read-only` · D `System` · G `When a workflow profile is active` · I `SIGN-OFF SECTION (end of form)`

### Workflow en aanvullende bronregels

- [ ] **INC-SIGN** · Verifieer het profiel `HSE-INCIDENT-SUPERVISION` uit `Sign-off Workflow` rij 28, inclusief geautoriseerde acties, toegestane partijen, volgorde, sign-off, correctieronde waar toepasselijk en bewaarde historie.
- [ ] **INC-NOTES** · Toets de ongenummerde opmerkingen van `HSE Incident Registration`, de bijbehorende gedeelde werkbladen, de voor dit formulier geldende Word-eisen en het eigen Form Log.
- [ ] **INC-H538** · Historie differs · OPUS-regel 538 · Excel rij 36 · Workflow profile HSE-INCIDENT-SUPERVISION · Stage numbering 1,3,4 (no stage 2); content matches the three Excel stages.
- [ ] **INC-H539** · Historie differs · OPUS-regel 539 · Field order · Excel: … 10 People, 11–15 injury/environment/damage, 16 Immediate response, 17 Authorities notified, 18 Witnesses, 19 Severity, 20 Investigation required, 21 Findings. Ours moves Witnesses up next to People and Authorities notified after Investigation required.
- [ ] **INC-H540** · Historie extra · OPUS-regel 540 · Extra "Closure note" in the form (Excel: closing is a sign-off action, no form row).

## 15 Agreements Made

Mockup `15-agreements-made.png` · Excelblad `Agreements Made` · Auditprioriteit Formulierspecifieke broncontrole.

### Visueel en functioneel bewijs

- [ ] **AGR-VIS01** · Voer VIS 01 uit voor dit formulier.
- [ ] **AGR-VIS02** · Voer VIS 02 uit voor dit formulier.
- [ ] **AGR-VIS03** · Voer VIS 03 uit voor dit formulier.
- [ ] **AGR-VIS04** · Voer VIS 04 uit voor dit formulier.
- [ ] **AGR-VIS05** · Voer VIS 05 uit voor dit formulier.
- [ ] **AGR-VIS06** · Voer POP uit voor dit formulier.
- [ ] **AGR-VIS07** · Vergelijk Source, Agreement, Follow-up en Sign-off. Gebruik dezelfde toestand met Meeting/source, Agreed by, type, categorie en agreement details.
- [ ] **AGR-VIS08** · Vergelijk Action required Yes en No. Controleer de conditionele Action owner, due date en gerelateerde gegevens plus Evidence / minutes.
- [ ] **AGR-VIS09** · Vergelijk de Supervision-, contractor- en clientkaarten waar van toepassing. Bewijs aparte ontvangst/bevestiging en de sluitingsreden via de workflowactie.

### Genummerde Excel-rijen

- [ ] **AGR-R003** · Veld 1 Agreement ID. · Excel rij 3, B–I. · C `System-generated` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only`
- [ ] **AGR-R004** · Veld 2 Project. · Excel rij 4, B–I. · C `Auto-filled` · D `Yes` · G `Always` · I `HIDDEN – auto, stored (record view / list / PDF only)`
- [ ] **AGR-R005** · Veld 2.1 Agreement / decision title. · Excel rij 5, B–I. · C `Short text` · D `Yes` · G `Always` · I `SHOWN – pre-filled, editable`
- [ ] **AGR-R006** · Veld 3 Meeting / agreement date. · Excel rij 6, B–I. · C `Date/time` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only` · **Historie** differs · OPUS-regel 486
- [ ] **AGR-R007** · Veld 4 Meeting / source. · Excel rij 7, B–I. · C `Click buttons + short text` · D `No` · G `Always` · I `SHOWN – user input`
- [ ] **AGR-R008** · Veld 5 Agreement type. · Excel rij 8, B–I. · C `Dropdown` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **AGR-R009** · Veld 6 Agreement category. · Excel rij 9, B–I. · C `Dependent dropdown` · D `Yes` · G `After Agreement type is selected` · I `SHOWN – user input`
- [ ] **AGR-R010** · Veld 8 Agreement details. · Excel rij 10, B–I. · C `Long text` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **AGR-R011** · Veld 9 Agreed by. · Excel rij 11, B–I. · C `Multi-select user / company dropdown` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **AGR-R012** · Veld 10 Action required. · Excel rij 12, B–I. · C `Click buttons` · D `Yes` · G `Always` · I `SHOWN – user input`
- [ ] **AGR-R013** · Veld 11 Action owner. · Excel rij 13, B–I. · C `User / contractor dropdown` · D `Conditional` · G `If Action required = Yes` · I `SHOWN – user input`
- [ ] **AGR-R014** · Veld 12 Due date. · Excel rij 14, B–I. · C `Date` · D `Conditional` · G `If Action required = Yes` · I `SHOWN – user input`
- [ ] **AGR-R015** · Veld 13 Related discipline / location. · Excel rij 15, B–I. · C `Dropdown + location selector` · D `No` · G `If applicable` · I `SHOWN – user input`
- [ ] **AGR-R016** · Veld 14 Related record. · Excel rij 16, B–I. · C `Linked record selector` · D `No` · G `If applicable` · I `SHOWN – user input`
- [ ] **AGR-R017** · Veld 15 Status. · Excel rij 17, B–I. · C `Read-only status (set by workflow actions)` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only` · **Historie** differs · OPUS-regel 497
- [ ] **AGR-R018** · Veld 16 Evidence / minutes. · Excel rij 18, B–I. · C `File upload – two buttons: "📷 Take a picture" (camera) + "📎 Add a file" (file picker)` · D `No` · G `Always` · I `SHOWN – user input`
- [ ] **AGR-R019** · Veld 17 Confirmation / closure note – MOVED to action dialog. · Excel rij 19, B–I. · C `Short text` · D `No` · G `When status changes` · I `NOT IN FORM – entered in Close / Approve action`
- [ ] **AGR-R020** · Veld 18 Recorded by. · Excel rij 20, B–I. · C `Auto-filled user` · D `Yes` · G `Always` · I `AUTO BAR (top of form) – visible, read-only`
- [ ] **AGR-R025** · Veld 19 Sign-off / review workflow. · Excel rij 25, B–I. · C `Linked workflow panel / repeatable sign-off log` · D `Conditional` · G `When this form is submitted or requires review/acknowledgement` · I `SIGN-OFF SECTION (end of form)`
- [ ] **AGR-R026** · Veld 20 Workflow status. · Excel rij 26, B–I. · C `System-generated / read-only` · D `System` · G `When a workflow profile is active` · I `SIGN-OFF SECTION (end of form)`

### Workflow en aanvullende bronregels

- [ ] **AGR-SIGN** · Verifieer het profiel `AGREEMENT-ACK-SUPERVISION` uit `Sign-off Workflow` rij 26, inclusief geautoriseerde acties, toegestane partijen, volgorde, sign-off, correctieronde waar toepasselijk en bewaarde historie.
- [ ] **AGR-NOTES** · Toets de ongenummerde opmerkingen van `Agreements Made`, de bijbehorende gedeelde werkbladen, de voor dit formulier geldende Word-eisen en het eigen Form Log.
- [ ] **AGR-H504** · Historie differs · OPUS-regel 504 · Field order · Excel: 3 Date, 4 Source, 5 Type, 6 Category, 8 Details, 9 Agreed by … 15 Status, 16 Evidence. Ours puts Agreed by before Type, and Evidence after Status (last).

## Acceptatie voor klantreview

- [ ] **EIND-01** · Alle 333 genummerde Excel-rijen, ongenummerde eisen en gedeelde regels hebben een resultaat op de oplevercommit. Historische controles zijn afgehandeld en nieuwe verschillen staan in het bewijsregister.
- [ ] **EIND-02** · Mockups 01–15 hebben allemaal een vergelijking van de bronstaat en eventuele conditionele toestanden. De normale route, volledige inhoud en laatste actie zijn zichtbaar. Elke aanwezige popup heeft de POP-controle doorlopen.
- [ ] **EIND-03** · Iedere relevante rol en workflow is getest. Doorloop concept, submit, heropenen, Form Log, bronlink en export. Controleer client/contractor-toegang, View as en servervalidatie met lokale fixtures.
- [ ] **EIND-04** · Alle 11 prioriteiten en alle overige toepasselijke Word-vereisten uit de uitvoeringsprompt zijn afgevinkt. De benodigde browserfixtures zijn aanwezig op de oplevercommit. Een vereiste test die door ontbrekende testdata wordt overgeslagen houdt het controlepunt open.
- [ ] **EIND-05** · Geef per formulier het bewijs en het aantal resterende verschillen. Alleen bij **0 open** op alle formulieren en de gerelateerde workflows mag de agent de implementatie gereed voor klantreview noemen.
