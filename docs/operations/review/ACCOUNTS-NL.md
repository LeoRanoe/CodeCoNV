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
