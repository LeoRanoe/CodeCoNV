# Handleiding reviewproject: Rapid Verify

Deze handleiding hoort bij het synthetische reviewproject **CODECO Reviewproject (synthetisch)**. Alle gegevens zijn fictief. Inloggegevens staan niet in deze map; u krijgt ze via het afgesproken veilige kanaal. Welke account bij welke rol hoort, staat in `ACCOUNTS-NL.md`. Voor de Rapid Verify-route logt u in als **Review Supervisor** (rol: hoofdtoezichthouder, mag verifiëren en ondertekenen).

Open daarna in de zijbalk **Rapid Verify**. Op een telefoon of tablet staat die onder de onderste balk, via **Meer**.

## 1. Het eerste scherm

![Rapid Verify, eerste scherm](screenshots/01-rapid-verify-start.png)

U ziet twee ingangen:

| Ingang | Waarvoor |
| --- | --- |
| **Te verifiëren werk** | Afgerond werk, NCR-correcties en bewijs van de aannemer dat op uw controle wacht. |
| **Bestekcontrole starten** | Een inzending, materiaallevering of inspectie formeel vergelijken met het bestek en het resultaat ondertekenen. |

Onder de ingangen staat **Zoeken in projectdocumenten**: een vraag stellen aan de projectbronnen of een tekst toetsen aan de bronpagina's.

**Verwacht:** het project toont "2 wachten" bij Te verifiëren werk: *Funderingsbalk gestort en afgewerkt* (locatie *Grid B-3*) en *Dekvloer begane grond afgewerkt (zonder locatie)*.

## 2. Te verifiëren werk

![Werklijst](screenshots/02-te-verifieren-werk.png)

1. Kies **Te verifiëren werk**. Elk item toont het recordnummer, de exacte locatie van het bronrecord (bijvoorbeeld *Grid B-3*; heeft het record die niet, dan de ruimte of het gebouw, en staat ook dat er niet, dan niets), de status en de knop **Verifiëren**. Zoek op **B-3**: het werkitem verschijnt ook al staat die tekst niet in de titel. **Record openen** brengt u naar het bronrecord.
2. Kies **Verifiëren**. De locatie op de bouwplaats staat al ingevuld. Bekijk het bewijs (*RV-WERKBEWIJS*), kies een resultaat (Akkoord, Gedeeltelijk gereed, Verdere actie nodig of Afgekeurd) en voeg zo nodig een foto of opmerking toe. Bij een ander resultaat dan Akkoord is een opmerking verplicht en kunt u een gekoppelde vervolgactie aanmaken.
3. Kies **Verificatie vastleggen**.

**Verwacht:** het item verdwijnt uit de werklijst. Onder **Verificatiehistorie** staat de verificatie met resultaat, verificateur en locatie. Heeft u een vervolgactie aangemaakt, dan staat die onder **Acties** en meldt de historie "Vervolgactie aangemaakt".

## 3. Bestekcontrole starten, in drie stappen

U kiest zelf welke stappen u doorloopt; bij elke stap staat wat nog ontbreekt ("Nog nodig: …").

### Stap 1. Kies de inzending en de bron

![Stap 1](screenshots/03-stap-1-inzending-en-bron.png)

- **Wat wordt gecontroleerd**: *Materiaallevering*, kies **Betonlevering A (certificaat C25/30)** en bij **Bijlage van de registratie** het certificaat *RV-CERT-A*.
- **Soort bron**: *Bestek of tekening (document)*, kies *RV-BESTEK-01* of de tekening *RV-TEKENING-01*. Wilt u tegen een BOQ-regel controleren, kies dan **BOQ-item** (*Constructiebeton funderingsbalken C30/37*).
- Elk document toont zijn revisie (bijvoorbeeld *rev A*). Krijgt een bron een nieuwe, goedgekeurde revisie terwijl uw controle openstaat, dan staat er achter het document *(vervangen)* en verschijnt een melding boven de documenten; de bewaarde controle behoudt de revisie die u werkelijk gebruikte en meldt **Gebaseerd op vervangen revisie**.
- **Artikel / paragraaf**: bijvoorbeeld *Bestek artikel 4.3 Beton*. Is er eerder een artikel gebruikt voor dezelfde materiaalgroep, dan stelt het scherm dat voor.

### Stap 2. Vergelijk per eis

![Stap 2](screenshots/04-stap-2-vergelijken.png)

Links staat de inzending, rechts het bestek (op een telefoon wisselt u met **Inzending** en **Bron (bestek)**; uw invoer blijft staan). Vul per eis een rij in: parameter *Sterkteklasse*, vereist *C30/37*, aangeboden *C25/30*, resultaat **Voldoet niet**, en zo nodig een paginaverwijzing.

Hulp is optioneel: **Rijen voorstellen uit de documenten** leest getallen met eenheid uit beide documenten en stelt rijen voor. U beoordeelt elke voorgestelde waarde zelf; de assistent beslist niets. Een lijst eisen bewaart u per materiaalgroep en laadt u de volgende keer opnieuw.

### Stap 3. Beoordelen en ondertekenen

![Stap 3](screenshots/05-stap-3-beoordelen-en-ondertekenen.png)

Het totaalresultaat volgt uit de rijen. Onderteken met **Nu ondertekenen** en kies **Controle ondertekenen en bewaren**.

**Verwacht (route "Voldoet niet"):** onder **Bewaarde controles** staat de controle met nummer (…-SPC-…), resultaat **Voldoet niet** en de keuzes **NCR aanmaken**, **Issue aanmaken** en (bij een inzending) **Terugsturen naar aannemer**. De levering kunt u daarna niet als geaccepteerd registreren.

![Bewaarde controles](screenshots/06-bewaarde-controles.png)

**Verwacht (route "Voldoet"):** *Betonlevering B (certificaat C30/37)* is al gecontroleerd en ondertekend: het voorbeeld staat onder **Bewaarde controles** met resultaat **Voldoet**. Voert u zelf een controle met opmerkingen uit, dan blijft die in **Acties** staan tot u hem als opgelost markeert.

## Opnieuw instellen

De reviewdata staat alleen in de testomgeving. Opnieuw opbouwen: zie `README.md` in deze map.
