# Accounts van het reviewproject

Alle accounts zijn synthetisch en alleen aangemaakt in de testomgeving. **Wachtwoorden staan niet in de repository.** Ze worden per opbouw gegenereerd en staan in `credentials-staging.json` (reviewomgeving https://codeco-review.vercel.app) en `credentials.json` (alleen lokaal) op de beheermachine (map `C:\Users\lrano\codeco-review-secrets\`, buiten de repository). Deel ze uitsluitend via het afgesproken veilige kanaal, per reviewer alleen het eigen account.

Project: **CODECO Reviewproject (synthetisch)** (REVIEW-001). Het account `review-buitenstaander` hoort alleen bij het tweede project (REVIEW-002) en bewijst de projectafscherming.

| Rol (rolcode in de app) | Testgebruikersnaam | Project | Eerste klik na inloggen | Wat u hier doet |
| --- | --- | --- | --- | --- |
| Hoofdtoezichthouder (`lead_supervisor`) | review-supervisor@codeco.test | REVIEW-001 | Kies het project, daarna **Rapid Verify** | Verifiëren, bestekcontrole ondertekenen, Aannemersportaal en Opdrachtgeversportaal bekijken |
| Opdrachtgever (`client`, oudere rol) | review-client@codeco.test | REVIEW-001 | Kies het project | Alleen lezen; geen Rapid Verify, geen verificatie |
| Opdrachtgever · goedkeurder (`client_approver`) | review-client-goedkeurder@codeco.test | REVIEW-001 | Kies het project, het Opdrachtgeversportaal opent | Een voorgelegd item goedkeuren of afwijzen |
| Aannemer (`contractor`, oudere rol) | review-contractor@codeco.test | REVIEW-001 | Kies het project, het Aannemersportaal opent | Bewijs indienen en na afkeuring opnieuw indienen |
| Aannemer · vertegenwoordiger (`contractor_representative`) | review-aannemer-vertegenwoordiger@codeco.test | REVIEW-001 | Kies het project, het Aannemersportaal opent | Reageren in het portaal; geen formulieren aanmaken |
| Project Manager (`project_manager`) | review-pm@codeco.test | REVIEW-001 | Kies het project, daarna **Rapid Verify** | Verifiëren en bestekcontrole ondertekenen |
| HSE-functionaris (`quality_hse_manager`) | review-hse@codeco.test | REVIEW-001 | Kies het project, daarna **Registraties & foto's** | HSE-registraties; verifiëren |
| Inspecteur (`supervisor`) | review-inspecteur@codeco.test | REVIEW-001 | Kies het project | Registreren; een bestekcontrole ondertekenen mag niet |
| Projectbeheerder (`organization_admin`) | review-beheer@codeco.test | alle projecten van de organisatie | Kies het project, daarna **Beheer** | Leden en rollen beheren |
| Geen toegang tot REVIEW-001 (`lead_supervisor` van REVIEW-002) | review-buitenstaander@codeco.test | alleen REVIEW-002 | Inloggen: REVIEW-001 staat niet in de lijst | Afscherming controleren |

Taal: elk account opent in de taal van de browser; kies rechtsboven **Nederlands** of **English**.

## Beperking die u moet weten
De oudere rol `contractor` kan technisch nog records aanmaken; de nieuwe aannemerrollen (`contractor_representative`, `contractor_admin`, `contractor_readonly`) niet. Dit staat als open punt F10 in de rolinventaris, wachtend op de goedgekeurde rolmatrix van de opdrachtgever. In het Aannemersportaal ziet de aannemer in beide gevallen geen formulier om records aan te maken.

## Accounts met naam en pincode (aannemers en opdrachtgever)
Aannemers en de opdrachtgever hebben geen e-mailadres nodig. Een beheerder maakt hun account aan in de app:

1. Open **Beheer**, daarna **Team en toegang**. Het venster **Gebruikers en toegang** opent; kies de tab **Naam en pincode**.
2. Kies **Aannemer** of **Opdrachtgever**, het project, de partij en de rechten.
3. Vul een naam in (bijvoorbeeld Leonardo) en een pincode van 4 tot 8 cijfers. Klik **Account aanmaken**.
4. Geef de naam en de pincode zelf door aan de persoon. De app verstuurt niets.

Inloggen gaat op het inlogscherm via **Met pincode**: naam en pincode. Hoofdletters en spaties in de naam tellen niet mee. De persoon komt direct in het eigen portaal van het project.

- Na 5 foute pincodes is het account 15 minuten vergrendeld. Na 10 foute pogingen blijft het dicht tot de beheerder een nieuwe pincode instelt.
- Per verbinding zijn 30 pogingen per kwartier toegestaan.
- Een pincode vergeten of het account vergrendeld: klik bij het account op **Nieuwe pincode**. Dat heft ook de vergrendeling op.
- Iemand toegang ontnemen: kies bij het lid onder **Huidige toegang** voor **Opschorten** of **Intrekken**. Inloggen met de pincode werkt dan niet meer.
- De app slaat de pincode alleen versleuteld op. Ook een beheerder kan hem achteraf niet opzoeken.

Een opdracht voor een aannemer: maak een actie aan met de aannemer als verantwoordelijke partij. De actie staat dan meteen in het Aannemersportaal. Na verificatie of annulering sluit het portaal het item. De opdrachtgever volgt alles onder **Status van het werk**.
